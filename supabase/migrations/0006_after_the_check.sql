-- GFG KIIT, part 6: what the full check of 28 December 2026 turned up.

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
      /* The title decides where somebody shows on the site, so it goes with the membership. Whoever comes back starts as a member. */
      if old.status = 'approved' then new.role_title := 'Member'; new.sort := 100; end if;
      if new.status = 'declined' then new.may_apply := false; end if;
    end if;
  end if;
  return new;
end $$;

create or replace function app.log_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb := case when tg_op = 'INSERT' then '{}' else to_jsonb(old) end; n jsonb := case when tg_op = 'DELETE' then '{}' else to_jsonb(new) end; r jsonb := case when tg_op = 'DELETE' then o else n end; cols text[] := '{}';
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(key order by key), '{}') into cols from jsonb_each(n) where o -> key is distinct from value;
    if cols = '{}' then return null; end if;
    /* Where somebody went, so the history can tell a no from an undo. It's one of six words and nothing they wrote. */
    if tg_table_name = 'people' and 'status' = any (cols) then cols := cols || ('status:' || (n ->> 'status')); end if;
  end if;
  insert into public.history_log (person_id, action, table_name, row_id, label, changed)
  values (app.me(), lower(tg_op), tg_table_name, coalesce(r ->> 'id', r ->> 'key', r ->> 'event_id'), left(coalesce(r ->> 'title', case when tg_table_name in ('people', 'companies', 'alumni', 'sponsors') then r ->> 'name' end), 100), cols);
  /* A medal often goes because its owner asked, so the name leaves the history too. */
  if tg_op = 'DELETE' and tg_table_name = 'alumni' then update public.history_log set label = null where table_name = 'alumni' and row_id = r ->> 'id'; end if;
  return null;
end $$;

/* A corrected name belongs on the passes already booked, and so on the certificates made from them. Events that are over keep what they had. */
create function app.rename_passes() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.rsvps r set name = new.name from public.events e where e.id = r.event_id and e.ends_at > now() and r.person_id = new.id and r.email is not null;
  return null;
end $$;
create trigger rename_passes after update of name on public.people for each row when (new.name is distinct from old.name) execute function app.rename_passes();

/* Whoever runs a domain's events may throw away a draft of theirs. */
drop policy "core deletes drafts" on public.events;
create policy "hosts delete drafts" on public.events for delete to authenticated using (app.hosts(domain) and state = 'draft' and not exists (select from public.albums a join public.photos p on p.album_id = a.id where a.event_id = events.id));

/* The page for past years sits in Handover, which is the president's alone. */
drop policy "the top two see past teams" on public.term_people;
create policy "president sees past teams" on public.term_people for select to authenticated using (app.at_least('president'));

/* Which line of which minutes a task was made from. The title can change afterwards. */
alter table public.tasks add column meeting_id uuid references public.meetings on delete set null, add column meeting_line text check (length(meeting_line) <= 5000);
create index on public.tasks (meeting_id);

/* Row level security hides your own application and its review from you. This only says whether one of yours still holds the results up. */
create function app.own_undecided(p_drive uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select from public.applications a left join public.reviews r on r.application_id = a.id where a.drive_id = p_drive and a.person_id = app.me() and a.stage <> 'withdrawn' and coalesce(r.decision, 'undecided') = 'undecided') $$;

revoke all on all functions in schema app from public;
grant execute on function app.own_undecided(uuid) to authenticated;
