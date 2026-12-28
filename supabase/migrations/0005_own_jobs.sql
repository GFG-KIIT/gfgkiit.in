-- GFG KIIT, part 5: every role gets what its own job needs, and nothing else. And one file with the minutes.

/* Who decides about a domain's people: the president, the vice president and its own lead. The core team used to count here too. */
create or replace function app.leads(of_domain text) returns boolean language sql stable security definer set search_path = '' as
$$ select app.at_least('vice_president') or coalesce(app.my_access() = 'lead' and of_domain is not null and of_domain = app.my_domain(), false) $$;
/* Who runs a domain's events. Administration has none, so its lead can't make any. */
create function app.hosts(of_domain text) returns boolean language sql stable security definer set search_path = '' as
$$ select app.at_least('core') or coalesce(app.my_access() = 'lead' and of_domain = app.my_domain() and of_domain <> 'administration', false) $$;
/* Day to day tasks and meetings. No domain means the whole chapter, and that belongs to the core team. */
create or replace function app.tends(of_domain text) returns boolean language sql stable security definer set search_path = '' as
$$ select app.leads(of_domain) or app.oversees(of_domain) or (of_domain is null and app.at_least('core')) $$;
create or replace function app.in_domain(of_domain text) returns boolean language sql stable security definer set search_path = '' as
$$ select app.at_least('vice_president') or (app.at_least('member') and (of_domain is null or of_domain = app.my_domain() or app.oversees(of_domain))) $$;

-- Events -------------------------------------------------------------------------------------------------------------
alter table public.events add constraint events_not_administration check (domain <> 'administration');
create or replace function app.guard_events() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if app.is_system() then return new; end if;
  if tg_op = 'INSERT' then new.created_by := app.me(); new.created_at := now(); else new.id := old.id; new.created_by := old.created_by; new.created_at := old.created_at; end if;
  /* A lead can't move an event into a domain they don't run. */
  if app.my_access() = 'lead' and not app.hosts(new.domain) then raise exception 'not_your_domain'; end if;
  return new;
end $$;
drop policy "team sees drafts" on public.events;
/* Asks about the row itself and not my_events(): a draft has to be visible to whoever is adding it at that very moment. */
create policy "team sees drafts" on public.events for select to authenticated using ((select app.at_least('core')) or domain = (select app.lead_of()));
drop policy "team adds events" on public.events;
create policy "team adds events" on public.events for insert to authenticated with check (app.hosts(domain));
drop policy "team edits events" on public.events;
create policy "team edits events" on public.events for update to authenticated using (app.runs_event(id)) with check (app.hosts(domain));
drop policy "team sees albums" on public.albums;
create policy "team sees albums" on public.albums for select to authenticated using ((select app.at_least('core')) or event_id in (select app.my_events()));

-- People -------------------------------------------------------------------------------------------------------------
drop policy "team sees their people" on public.people;
create policy "team sees their people" on public.people for select to authenticated using ((select app.at_least('vice_president')) or domain = (select app.lead_of()));
drop policy "own private details" on public.people_private;
create policy "own private details" on public.people_private for select to authenticated using (person_id = app.me() or app.at_least('vice_president'));
drop policy "team reads requests" on public.member_requests;
create policy "whoever decides reads requests" on public.member_requests for select to authenticated using ((select app.at_least('vice_president')) or person_id in (select p.id from public.people p where p.domain = (select app.lead_of())));

create or replace function app.guard_people() returns trigger language plpgsql set search_path = '' as $$
declare mine public.access_level; self boolean; top boolean; lead_decides boolean;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  mine := app.my_access(); self := new.id is not distinct from app.me(); top := mine >= 'vice_president';
  if tg_op = 'INSERT' then
    if not top then raise exception 'not_allowed'; end if;
    if new.status = 'approved' then new.approved_by := app.me(); new.approved_at := now(); new.decided_by := app.me(); new.decided_at := now(); if new.access = 'guest' then new.access := 'member'; end if; end if;
    if mine <> 'president' and new.access >= mine then raise exception 'not_allowed'; end if;
    return new;
  end if;
  new.id := old.id; new.created_at := old.created_at; new.approved_by := old.approved_by; new.approved_at := old.approved_at; new.decided_by := old.decided_by; new.decided_at := old.decided_at;
  /* A title shows on the public site, and says who somebody is. So it goes with access. */
  if (new.access, new.may_apply, new.role_title, new.sort) is distinct from (old.access, old.may_apply, old.role_title, old.sort) and not top then raise exception 'not_allowed'; end if;
  /* Only a president makes a president or a vice president, or changes one. */
  if new.access <> old.access and mine <> 'president' and new.access >= mine then raise exception 'not_allowed'; end if;
  if not self and mine <> 'president' and old.access >= mine then raise exception 'not_allowed'; end if;
  if self and not top then
    /* What was approved stays what was approved. Before that, app.ask_to_join() sets the domain. */
    if new.name is distinct from old.name and old.status in ('approved', 'alumni') then raise exception 'name_is_fixed'; end if;
    if new.domain is distinct from old.domain then raise exception 'domain_is_fixed'; end if;
  end if;
  if new.status <> old.status then
    /* A lead answers whoever applied to their own domain, and may take their own answer back for an hour. Everything else is for the president and vice president. */
    lead_decides := coalesce(mine = 'lead' and not self and old.domain = app.my_domain() and new.domain = old.domain and (
      (old.status = 'waiting' and new.status in ('approved', 'declined'))
      or (new.status = 'waiting' and old.status in ('approved', 'declined') and old.access <= 'member' and old.decided_by = app.me() and old.decided_at > now() - interval '1 hour')), false);
    if not (top or lead_decides or (self and old.status = 'new' and new.status = 'student')) then raise exception 'not_allowed'; end if;
    if not self then new.decided_by := app.me(); new.decided_at := now(); end if;
    if new.status = 'approved' then
      new.approved_by := app.me(); new.approved_at := now();
      if new.access = 'guest' then new.access := 'member'; end if;
    else
      new.access := 'guest';
      if new.status = 'declined' then new.may_apply := false; end if;
    end if;
  end if;
  return new;
end $$;

-- Recruitment: drives belong to the top two, applications to the lead of their domain -----------------------------------
create or replace function app.my_reviews() returns setof uuid language sql stable security definer set search_path = '' as
$$ select a.id from public.applications a where a.person_id <> app.me() and (app.at_least('vice_president') or a.domain = app.lead_of()) $$;
drop policy "team sees drives" on public.drives;
create policy "the top two see draft drives" on public.drives for select to authenticated using (app.at_least('vice_president'));
drop policy "core runs drives" on public.drives;
create policy "the top two plan drives" on public.drives for insert to authenticated with check (app.at_least('vice_president') and state <> 'released');
drop policy "core edits drives" on public.drives;
create policy "the top two edit drives" on public.drives for update to authenticated using (app.at_least('vice_president') and state <> 'released') with check (app.at_least('vice_president') and state <> 'released');
drop policy "core deletes drafts" on public.drives;
create policy "the top two delete drafts" on public.drives for delete to authenticated using (app.at_least('vice_president') and state = 'draft');
drop policy "reviewers see applications" on public.applications;
create policy "reviewers see applications" on public.applications for select to authenticated using (person_id <> (select app.me()) and ((select app.at_least('vice_president')) or domain = (select app.lead_of())));

-- Sponsors and money: the president and the vice president, nobody else -----------------------------------------------
drop policy "sponsor team" on public.sponsors;
create policy "the top two run sponsors" on public.sponsors for all to authenticated using (app.at_least('vice_president')) with check (app.at_least('vice_president'));
drop policy "sponsor team" on public.sponsor_promises;
create policy "the top two run promises" on public.sponsor_promises for all to authenticated using (app.at_least('vice_president')) with check (app.at_least('vice_president'));
drop policy "event team sees money" on public.budgets;
drop policy "core sets budgets" on public.budgets;
create policy "the top two run budgets" on public.budgets for all to authenticated using (app.at_least('vice_president')) with check (app.at_least('vice_president'));
drop policy "event team sees bills" on public.bills;
drop policy "event team adds bills" on public.bills;
drop policy "core runs bills" on public.bills;
drop policy "core deletes bills" on public.bills;
create policy "the top two run bills" on public.bills for all to authenticated using (app.at_least('vice_president')) with check (app.at_least('vice_president'));

drop policy "team sees terms" on public.terms;
drop policy "team sees past teams" on public.term_people;
create policy "the top two see past teams" on public.term_people for select to authenticated using (app.at_least('vice_president'));

-- Tasks --------------------------------------------------------------------------------------------------------------
create or replace function app.guard_tasks() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if app.is_system() then return new; end if;
  if tg_op = 'INSERT' then new.created_by := app.me(); new.created_at := now(); new.done_at := null; else
    new.id := old.id; new.created_by := old.created_by; new.created_at := old.created_at; new.done_at := old.done_at;
    /* Nobody can push a task into a domain they don't look after. */
    if new.domain is distinct from old.domain and not app.tends(new.domain) then raise exception 'not_allowed'; end if;
    /* A member with a task may only move it along. */
    if not app.tends(old.domain) and (new.title, new.details, new.domain, new.event_id, new.owner_id, new.due_on) is distinct from (old.title, old.details, old.domain, old.event_id, old.owner_id, old.due_on) then raise exception 'not_allowed'; end if;
  end if;
  /* A domain's tasks go to its own people, the chapter's to anyone approved. */
  if new.owner_id is not null and (tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id) and not exists (
    select from public.people p where p.id = new.owner_id and p.status = 'approved' and (new.domain is null or p.domain = new.domain or app.at_least('vice_president'))) then raise exception 'not_allowed'; end if;
  new.done_at := case when new.state = 'done' then coalesce(new.done_at, now()) end;
  return new;
end $$;

-- A file with the minutes ----------------------------------------------------------------------------------------------
/* One for each meeting. The path sits in the meeting's own folder, so nobody can point their minutes at another meeting's file and get it deleted. */
alter table public.minutes
  add column file_path text unique check (length(file_path) <= 120 and file_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|docx|txt)$'),
  add column file_name text check (length(file_name) between 1 and 120),
  add column file_size integer check (file_size between 1 and 2097152),
  add constraint minutes_own_folder check (file_path like meeting_id || '/%'),
  add constraint minutes_whole_file check ((file_path is null) = (file_name is null) and (file_path is null) = (file_size is null));
grant insert (file_path, file_name, file_size), update (file_path, file_name, file_size) on public.minutes to authenticated;
create or replace function app.guard_minutes() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if app.is_system() then return new; end if;
  if tg_op = 'UPDATE' then new.meeting_id := old.meeting_id; end if;
  new.written_by := app.me(); new.changed_at := now();
  if new.published_at is not null then
    if (select m.starts_at from public.meetings m where m.id = new.meeting_id) > now() then raise exception 'not_yet'; end if;
    if new.file_path is null and btrim(concat(new.discussed, new.decided, new.next_steps)) = '' then raise exception 'empty_minutes'; end if;
    new.published_at := now();
    if tg_op = 'UPDATE' then new.published_at := coalesce(old.published_at, now()); end if;
  end if;
  return new;
end $$;

revoke all on all functions in schema app from public;
grant execute on function app.hosts(text) to authenticated;
