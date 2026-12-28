-- GFG KIIT, part 4: leads approve for their own domain, a vice president, the Administration domain, meeting options and minutes.

-- Deciding who is in -------------------------------------------------------------------------------------------------
/* Who answered last, and when. Only this lets a lead take back their own answer without touching the president's. */
alter table public.people add column decided_by uuid references public.people on delete set null, add column decided_at timestamptz;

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
  if (new.access, new.may_apply) is distinct from (old.access, old.may_apply) and not top then raise exception 'not_allowed'; end if;
  /* Only a president makes a president or a vice president, or changes one. */
  if new.access <> old.access and mine <> 'president' and new.access >= mine then raise exception 'not_allowed'; end if;
  if (new.role_title, new.sort) is distinct from (old.role_title, old.sort) and mine < 'core' then raise exception 'not_allowed'; end if;
  if not self and mine <> 'president' and old.access >= mine then raise exception 'not_allowed'; end if;
  if self and mine < 'core' then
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

drop policy "president adds people" on public.people;
create policy "the top two add people" on public.people for insert to authenticated with check (app.at_least('vice_president'));
drop policy "president adds private details" on public.people_private;
/* The address decides who signs in as this person. So a vice president can't give one to a president's row and walk in through it. */
create policy "the top two add private details" on public.people_private for insert to authenticated with check (
  user_id is null and app.at_least('vice_president') and (app.at_least('president') or exists (select from public.people p where p.id = person_id and p.access < 'vice_president')));
drop policy "president opens applications" on public.membership;
create policy "the top two open applications" on public.membership for update to authenticated using (app.at_least('vice_president')) with check (app.at_least('vice_president'));
drop policy "president reads history" on public.history_log;
create policy "the top two read history" on public.history_log for select to authenticated using (app.at_least('vice_president'));
drop policy "president runs terms" on public.terms;
create policy "the top two run terms" on public.terms for all to authenticated using (app.at_least('vice_president')) with check (app.at_least('vice_president'));

/* As before, and now the vice president can release too. */
create or replace function app.release_results(p_drive uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d public.drives; a record; yes integer := 0; no integer := 0;
begin
  if not app.at_least('vice_president') then raise exception 'not_allowed'; end if;
  select * into d from public.drives where id = p_drive for update;
  if d.id is null or d.state <> 'closed' then raise exception 'close_it_first'; end if;
  if exists (select from public.applications x left join public.reviews r on r.application_id = x.id where x.drive_id = p_drive and x.stage <> 'withdrawn' and coalesce(r.decision, 'undecided') = 'undecided') then raise exception 'some_undecided'; end if;
  for a in select x.id, x.person_id, x.domain, r.decision, p.name, v.email from public.applications x join public.reviews r on r.application_id = x.id join public.people p on p.id = x.person_id join public.people_private v on v.person_id = x.person_id where x.drive_id = p_drive and x.stage <> 'withdrawn' loop
    if a.decision = 'yes' then
      yes := yes + 1;
      update public.people set status = 'approved', approved_by = app.me(), approved_at = now(), decided_by = app.me(), decided_at = now(), domain = case when access >= 'lead' then domain else a.domain end, access = greatest(access, 'member') where id = a.person_id;
    else no := no + 1; end if;
    perform app.queue_mail(a.email, case when a.decision = 'yes' then 'application_yes' else 'application_no' end, jsonb_build_object('name', a.name, 'drive', d.title, 'slug', d.slug, 'domain', a.domain), 'result:' || a.id);
  end loop;
  update public.drives set state = 'released', released_at = now() where id = p_drive;
  return jsonb_build_object('yes', yes, 'no', no);
end $$;

-- Administration -----------------------------------------------------------------------------------------------------
/* The domain that looks after the other domains. Its members only reach the domains they're assigned to here. */
create table public.domain_admins (
  domain text not null check (domain ~ '^[a-z-]{2,40}$' and domain <> 'administration'),
  person_id uuid not null references public.people on delete cascade,
  assigned_by uuid references public.people on delete set null,
  created_at timestamptz not null default now(),
  primary key (domain, person_id)
);
create index on public.domain_admins (person_id);

/* Who says which admin looks after which domain. */
create function app.heads_admins() returns boolean language sql stable security definer set search_path = '' as
$$ select app.at_least('vice_president') or coalesce(app.my_access() = 'lead' and app.my_domain() = 'administration', false) $$;
/* The admin lead looks after every domain, an admin the ones they were given. */
create function app.oversees(of_domain text) returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce(of_domain is not null and app.at_least('member') and app.my_domain() = 'administration' and (app.my_access() = 'lead' or exists (
     select from public.domain_admins a where a.domain = of_domain and a.person_id = app.me())), false) $$;
/* Runs the day to day of this domain: its lead, its admins, the core team. Tasks and meetings ask this. Events, RSVPs, money and people still ask app.leads(). */
create function app.tends(of_domain text) returns boolean language sql stable security definer set search_path = '' as
$$ select app.leads(of_domain) or app.oversees(of_domain) $$;
create or replace function app.in_domain(of_domain text) returns boolean language sql stable security definer set search_path = '' as
$$ select app.at_least('core') or (app.at_least('member') and (of_domain is null or of_domain = app.my_domain() or app.oversees(of_domain))) $$;

/* One or two to a domain. The lock makes two people assigning at the same moment go one after the other. */
create function app.guard_domain_admins() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('domain_admins:' || new.domain, 0));
  if not exists (select from public.people p where p.id = new.person_id and p.status = 'approved' and p.domain = 'administration') then raise exception 'not_an_admin'; end if;
  if (select count(*) from public.domain_admins a where a.domain = new.domain and a.person_id <> new.person_id) >= 2 then raise exception 'two_already'; end if;
  return new;
end $$;
create trigger guard before insert on public.domain_admins for each row execute function app.guard_domain_admins();
create trigger stamp before insert on public.domain_admins for each row execute function app.stamp('assigned_by');
/* Whoever leaves Administration, or the chapter, stops looking after anything. */
create function app.drop_admin() returns trigger language plpgsql security definer set search_path = '' as $$ begin delete from public.domain_admins where person_id = new.id; return null; end $$;
create trigger drop_admin after update of domain, status on public.people for each row
  when (old.domain = 'administration' and (new.domain is distinct from 'administration' or new.status <> 'approved')) execute function app.drop_admin();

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
  /* A domain's tasks go to its own people. The core team may give one to anyone approved. */
  if new.owner_id is not null and (tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id) and not exists (
    select from public.people p where p.id = new.owner_id and p.status = 'approved' and (app.at_least('core') or p.domain = new.domain)) then raise exception 'not_allowed'; end if;
  new.done_at := case when new.state = 'done' then coalesce(new.done_at, now()) end;
  return new;
end $$;

-- Meetings -----------------------------------------------------------------------------------------------------------
alter table public.meetings
  add column mode text check (mode in ('online', 'offline', 'hybrid')),
  add column link text check (length(link) <= 500 and link ~ '^https://'),
  add column long integer not null default 60 check (long between 10 and 600);
update public.meetings set mode = case when place ~ '^https://' then 'online' else 'offline' end, link = case when place ~ '^https://' then place end, place = case when place ~ '^https://' then null else place end;
alter table public.meetings alter column mode set not null, alter column mode set default 'offline',
  /* A call has no room and a room has no call. "hybrid" has both. */
  add constraint meetings_where check ((mode <> 'offline' or link is null) and (mode <> 'online' or place is null));

/* Kept apart from the meeting, so a draft can stay with the people who write it. */
create table public.minutes (
  meeting_id uuid primary key references public.meetings on delete cascade,
  discussed text check (length(discussed) <= 10000),
  decided text check (length(decided) <= 5000),
  next_steps text check (length(next_steps) <= 5000),
  /* Null while it's a draft. Set, it's in the history for everyone the meeting was for. */
  published_at timestamptz,
  written_by uuid references public.people on delete set null,
  changed_at timestamptz not null default now()
);
insert into public.minutes (meeting_id, discussed, written_by, published_at) select id, notes, created_by, now() from public.meetings where notes is not null;
alter table public.meetings drop column notes;

/* Whoever looks after the domain. For a meeting of the whole chapter: the core team and everyone in Administration. */
create function app.writes_minutes(of_meeting uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select from public.meetings m where m.id = of_meeting and (app.tends(m.domain) or (m.domain is null and app.at_least('member') and app.my_domain() = 'administration'))) $$;
create function app.guard_minutes() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if app.is_system() then return new; end if;
  if tg_op = 'UPDATE' then new.meeting_id := old.meeting_id; end if;
  new.written_by := app.me(); new.changed_at := now();
  if new.published_at is not null then
    if (select m.starts_at from public.meetings m where m.id = new.meeting_id) > now() then raise exception 'not_yet'; end if;
    if btrim(concat(new.discussed, new.decided, new.next_steps)) = '' then raise exception 'empty_minutes'; end if;
    new.published_at := now();
    if tg_op = 'UPDATE' then new.published_at := coalesce(old.published_at, now()); end if;
  end if;
  return new;
end $$;
create trigger guard before insert or update on public.minutes for each row execute function app.guard_minutes();

/* How each domain is doing, in numbers only: no name of anyone who applied, booked or is late. Only for the domains whoever asks looks after. */
create function app.domain_health(p_domains text[]) returns table (
  domain text, members integer, leads integer, waiting integer, waiting_days integer, open_tasks integer, late_tasks integer,
  next_meeting timestamptz, last_meeting timestamptz, no_minutes integer, coming_events integer, draft_events integer
) language sql stable security definer set search_path = '' as $$
  select d.slug, p.members, p.leads, p.waiting, p.waiting_days, t.open_tasks, t.late_tasks, m.next_meeting, m.last_meeting, m.no_minutes, e.coming_events, e.draft_events
  from unnest(p_domains) with ordinality d(slug, n)
  cross join lateral (select count(*) filter (where x.status = 'approved')::integer as members, count(*) filter (where x.status = 'approved' and x.access = 'lead')::integer as leads,
      count(*) filter (where x.status = 'waiting')::integer as waiting, coalesce(extract(day from now() - min(r.asked_at) filter (where x.status = 'waiting')), 0)::integer as waiting_days
    from public.people x left join public.member_requests r on r.person_id = x.id where x.domain = d.slug) p
  cross join lateral (select count(*)::integer as open_tasks, count(*) filter (where x.due_on < (now() at time zone 'Asia/Kolkata')::date)::integer as late_tasks from public.tasks x where x.domain = d.slug and x.state <> 'done') t
  cross join lateral (select min(x.starts_at) filter (where x.starts_at > now()) as next_meeting, max(x.starts_at) filter (where x.starts_at <= now()) as last_meeting,
      count(*) filter (where x.starts_at + make_interval(mins => x.long) < now() and x.starts_at > now() - interval '60 days' and not exists (select from public.minutes n where n.meeting_id = x.id and n.published_at is not null))::integer as no_minutes
    from public.meetings x where x.domain = d.slug) m
  cross join lateral (select count(*) filter (where x.state = 'published')::integer as coming_events, count(*) filter (where x.state = 'draft')::integer as draft_events from public.events x where x.domain = d.slug and x.ends_at > now()) e
  where app.tends(d.slug) order by d.n
$$;

-- Handover -----------------------------------------------------------------------------------------------------------
/* As before, and the new year starts with no admin assigned to anything. */
create or replace function app.hand_over(p_term text, p_president uuid, p_leaving uuid[]) returns jsonb language plpgsql security definer set search_path = '' as $$
declare old_term uuid; n integer;
begin
  if not app.at_least('president') then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(7012026);
  if p_president = any (p_leaving) then raise exception 'president_is_leaving'; end if;
  if not exists (select from public.people p join public.people_private v on v.person_id = p.id where p.id = p_president and p.status = 'approved' and v.user_id is not null) then raise exception 'president_not_ready'; end if;
  select id into old_term from public.terms where ended_at is null order by started_at desc limit 1;
  if old_term is null then insert into public.terms (name) values ('Before ' || left(p_term, 12)) returning id into old_term; end if;
  insert into public.term_people select old_term, id, name, role_title, domain, access from public.people where status = 'approved' and access >= 'member' on conflict do nothing;
  update public.terms set ended_at = now() where id = old_term;
  insert into public.terms (name) values (p_term);
  update public.people set access = 'president', role_title = 'President', sort = 1 where id = p_president;
  /* Everyone starts the year as a member. The new president hands out the roles again. */
  update public.people set access = 'member', role_title = 'Member', sort = 100 where status = 'approved' and id <> p_president and (access > 'member' or role_title <> 'Member' or sort <> 100);
  delete from public.domain_admins;
  update public.people set status = 'alumni', access = 'guest' where id = any (p_leaving) and status = 'approved';
  get diagnostics n = row_count;
  update public.people set year = least(year + 1, 4) where status = 'approved' and year is not null;
  return jsonb_build_object('left', n);
end $$;

-- Rules --------------------------------------------------------------------------------------------------------------
create trigger log after insert or update or delete on public.domain_admins for each row execute function app.log_change();
create trigger log after insert or update or delete on public.minutes for each row execute function app.log_change();
alter table public.domain_admins enable row level security;
alter table public.minutes enable row level security;

create policy "members see who looks after what" on public.domain_admins for select to authenticated using (app.at_least('member'));
create policy "the admin lead assigns" on public.domain_admins for insert to authenticated with check (app.heads_admins());
create policy "the admin lead takes back" on public.domain_admins for delete to authenticated using (app.heads_admins());

drop policy "leads add tasks" on public.tasks;
drop policy "move tasks along" on public.tasks;
drop policy "leads delete tasks" on public.tasks;
create policy "whoever runs it adds tasks" on public.tasks for insert to authenticated with check (app.tends(domain));
create policy "move tasks along" on public.tasks for update to authenticated using (app.tends(domain) or (app.at_least('member') and owner_id = app.me())) with check (app.tends(domain) or (app.at_least('member') and owner_id = app.me()));
create policy "whoever runs it deletes tasks" on public.tasks for delete to authenticated using (app.tends(domain));
drop policy "leads run meetings" on public.meetings;
create policy "whoever runs it runs meetings" on public.meetings for all to authenticated using (app.tends(domain)) with check (app.tends(domain));
drop policy "leads mark who came" on public.meeting_people;
create policy "whoever writes the minutes marks who came" on public.meeting_people for all to authenticated using (app.writes_minutes(meeting_id)) with check (app.writes_minutes(meeting_id));

/* The meeting's own rule decides who the history is for. */
create policy "published minutes are for whoever sees the meeting" on public.minutes for select to authenticated using (published_at is not null and exists (select from public.meetings m where m.id = meeting_id));
create policy "writers see drafts" on public.minutes for select to authenticated using (app.writes_minutes(meeting_id));
create policy "writers start minutes" on public.minutes for insert to authenticated with check (app.writes_minutes(meeting_id));
create policy "writers change minutes" on public.minutes for update to authenticated using (app.writes_minutes(meeting_id)) with check (app.writes_minutes(meeting_id));

revoke all on public.domain_admins, public.minutes from anon, authenticated;
grant select, insert (domain, person_id), delete on public.domain_admins to authenticated;
grant select, insert (meeting_id, discussed, decided, next_steps, published_at), update (discussed, decided, next_steps, published_at) on public.minutes to authenticated;

revoke all on all functions in schema app from public;
grant execute on function app.heads_admins(), app.oversees(text), app.tends(text), app.writes_minutes(uuid), app.domain_health(text[]) to authenticated;
