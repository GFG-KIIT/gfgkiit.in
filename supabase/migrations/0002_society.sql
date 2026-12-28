-- GFG KIIT, part 2: recruitment, certificates, sponsors, tasks, meetings, money, handover.

create type public.drive_state as enum ('draft', 'open', 'closed', 'released');
create type public.application_stage as enum ('applied', 'interview', 'withdrawn');
create type public.decision as enum ('undecided', 'yes', 'no');
create type public.sponsor_stage as enum ('to_ask', 'asked', 'talking', 'agreed', 'done', 'declined');
create type public.task_state as enum ('todo', 'doing', 'done');
create type public.bill_state as enum ('to_pay_back', 'paid_back', 'not_needed');

-- Recruitment ------------------------------------------------------------------------------------------------------
create table public.drives (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
  title text not null check (length(title) between 1 and 100),
  intro text not null default '' check (length(intro) <= 1000),
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  domains text[] not null check (cardinality(domains) between 1 and 30),
  /* [{ "id": "why", "label": "…", "hint": "…", "max": 600, "required": true }] */
  questions jsonb not null default '[]' check (jsonb_typeof(questions) = 'array'),
  state public.drive_state not null default 'draft',
  released_at timestamptz,
  created_at timestamptz not null default now(),
  check (closes_at > opens_at)
);
create table public.slots (
  id uuid primary key default gen_random_uuid(),
  drive_id uuid not null references public.drives on delete cascade,
  domain text not null,
  starts_at timestamptz not null,
  minutes integer not null default 15 check (minutes between 5 and 180),
  place text not null check (length(place) between 1 and 120),
  room_for integer not null default 1 check (room_for between 1 and 50)
);
create index on public.slots (drive_id, domain, starts_at);
create table public.applications (
  id uuid primary key default gen_random_uuid(),
  drive_id uuid not null references public.drives on delete cascade,
  person_id uuid not null references public.people on delete cascade,
  domain text not null,
  answers jsonb not null default '{}' check (jsonb_typeof(answers) = 'object' and length(answers::text) <= 20000),
  /* What the applicant may see. The decision is kept apart, in `reviews`, until results are released. */
  stage public.application_stage not null default 'applied',
  slot_id uuid references public.slots on delete set null,
  created_at timestamptz not null default now(),
  unique (drive_id, person_id)
);
create index on public.applications (drive_id, domain, stage);
create table public.reviews (
  application_id uuid primary key references public.applications on delete cascade,
  decision public.decision not null default 'undecided',
  decided_by uuid references public.people on delete set null
);
create table public.scores (
  application_id uuid not null references public.applications on delete cascade,
  by_person uuid not null references public.people on delete cascade,
  score smallint not null check (score between 1 and 5),
  note text check (length(note) <= 1000),
  primary key (application_id, by_person)
);
create function app.reviews_application(of_application uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select from public.applications a where a.id = of_application and app.leads(a.domain) and a.person_id <> app.me()) $$;
create function app.my_reviews() returns setof uuid language sql stable security definer set search_path = '' as
$$ select a.id from public.applications a where a.person_id <> app.me() and (app.at_least('core') or a.domain = app.lead_of()) $$;
create function app.my_applicants() returns setof uuid language sql stable security definer set search_path = '' as
$$ select a.person_id from public.applications a where a.domain = app.lead_of() and a.person_id <> app.me() $$;

create function app.apply(p_drive uuid, p_domain text, p_answers jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare d public.drives; who uuid := app.me(); q jsonb; clean jsonb := '{}'; answer text; old_domain text; result uuid;
begin
  if who is null then raise exception 'sign_in_needed'; end if;
  select * into d from public.drives where id = p_drive for share;
  if d.id is null or d.state <> 'open' or now() < d.opens_at or now() >= d.closes_at then raise exception 'drive_closed'; end if;
  if p_domain is null or not p_domain = any (d.domains) then raise exception 'bad_domain'; end if;
  for q in select * from jsonb_array_elements(d.questions) loop
    answer := btrim(coalesce(p_answers ->> (q ->> 'id'), ''));
    if answer = '' and coalesce((q ->> 'required')::boolean, false) then raise exception 'answer_missing'; end if;
    if length(answer) > coalesce((q ->> 'max')::integer, 1000) then raise exception 'answer_too_long'; end if;
    clean := clean || jsonb_build_object(q ->> 'id', answer);
  end loop;
  select domain into old_domain from public.applications where drive_id = p_drive and person_id = who for update;
  insert into public.applications as a (drive_id, person_id, domain, answers) values (p_drive, who, p_domain, clean)
  on conflict (drive_id, person_id) do update set domain = excluded.domain, answers = excluded.answers, stage = 'applied' where a.stage in ('applied', 'withdrawn')
  returning id into result;
  if result is null then raise exception 'already_in_interviews'; end if;
  /* A yes from one domain must not follow them into another. */
  if old_domain is distinct from p_domain then delete from public.reviews where application_id = result; delete from public.scores where application_id = result; end if;
  perform app.queue_mail((select email from public.people_private where person_id = who), 'application_received', jsonb_build_object('name', (select name from public.people where id = who), 'drive', d.title, 'slug', d.slug, 'domain', p_domain), 'applied:' || result);
  return result;
end $$;
create function app.withdraw(p_application uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  /* Waits for results that are going out right now. */
  perform from public.drives where id = (select drive_id from public.applications where id = p_application and person_id = app.me()) for share;
  update public.applications a set stage = 'withdrawn', slot_id = null where id = p_application and person_id = app.me() and exists (select from public.drives d where d.id = a.drive_id and d.state <> 'released');
  if not found then raise exception 'not_allowed'; end if;
end $$;
create function app.take_slot(p_application uuid, p_slot uuid) returns void language plpgsql security definer set search_path = '' as $$
declare a public.applications; s public.slots;
begin
  select * into s from public.slots where id = p_slot for update;
  select * into a from public.applications where id = p_application for update;
  if a.id is null or a.person_id is distinct from app.me() or a.stage <> 'interview' then raise exception 'not_allowed'; end if;
  if s.id is null or s.drive_id <> a.drive_id or s.domain <> a.domain or s.starts_at <= now() then raise exception 'slot_gone'; end if;
  if (select count(*) from public.applications where slot_id = p_slot and id <> a.id) >= s.room_for then raise exception 'slot_full'; end if;
  update public.applications set slot_id = p_slot where id = a.id;
end $$;
create function app.invite_to_interview(p_application uuid) returns void language plpgsql security definer set search_path = '' as $$
declare a public.applications; d public.drives;
begin
  if not app.reviews_application(p_application) then raise exception 'not_allowed'; end if;
  update public.applications set stage = 'interview' where id = p_application and stage = 'applied' returning * into a;
  if a.id is null then return; end if;
  select * into d from public.drives where id = a.drive_id;
  if d.state = 'released' then raise exception 'already_released'; end if;
  /* Someone who withdrew and applied again hears again, so the key is new each time. The stage above already stops a second mail for one invitation. */
  delete from public.mail_queue where dedupe_key like 'interview:' || a.id || ':%' and sent_at is null;
  perform app.queue_mail((select email from public.people_private where person_id = a.person_id), 'interview_invite', jsonb_build_object('name', (select name from public.people where id = a.person_id), 'drive', d.title, 'slug', d.slug, 'domain', a.domain), 'interview:' || a.id || ':' || extract(epoch from clock_timestamp()));
end $$;
/* Everyone hears on the same day. A yes makes them a member of that domain, so only a president can let it out. */
create function app.release_results(p_drive uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d public.drives; a record; yes integer := 0; no integer := 0;
begin
  if not app.at_least('president') then raise exception 'not_allowed'; end if;
  select * into d from public.drives where id = p_drive for update;
  if d.id is null or d.state <> 'closed' then raise exception 'close_it_first'; end if;
  if exists (select from public.applications x left join public.reviews r on r.application_id = x.id where x.drive_id = p_drive and x.stage <> 'withdrawn' and coalesce(r.decision, 'undecided') = 'undecided') then raise exception 'some_undecided'; end if;
  for a in select x.id, x.person_id, x.domain, r.decision, p.name, v.email from public.applications x join public.reviews r on r.application_id = x.id join public.people p on p.id = x.person_id join public.people_private v on v.person_id = x.person_id where x.drive_id = p_drive and x.stage <> 'withdrawn' loop
    if a.decision = 'yes' then
      yes := yes + 1;
      update public.people set status = 'approved', approved_by = app.me(), approved_at = now(), domain = case when access >= 'lead' then domain else a.domain end, access = greatest(access, 'member') where id = a.person_id;
    else no := no + 1; end if;
    perform app.queue_mail(a.email, case when a.decision = 'yes' then 'application_yes' else 'application_no' end, jsonb_build_object('name', a.name, 'drive', d.title, 'slug', d.slug, 'domain', a.domain), 'result:' || a.id);
  end loop;
  update public.drives set state = 'released', released_at = now() where id = p_drive;
  return jsonb_build_object('yes', yes, 'no', no);
end $$;
/* Checks again with the application locked, because the applicant may be changing domain at this moment. After release nothing moves. */
create function app.guard_reviews() returns trigger language plpgsql security definer set search_path = '' as $$
declare a public.applications; released boolean;
begin
  if app.is_system() then return new; end if;
  if tg_op = 'UPDATE' then new.application_id := old.application_id; end if;
  select d.state = 'released' into released from public.drives d where d.id = (select drive_id from public.applications where id = new.application_id) for share;
  select * into a from public.applications where id = new.application_id for share;
  if a.id is null or a.person_id = app.me() or not app.leads(a.domain) then raise exception 'not_allowed'; end if;
  if released then raise exception 'already_released'; end if;
  if tg_table_name = 'reviews' then new.decided_by := app.me(); end if;
  return new;
end $$;
create trigger guard before insert or update on public.reviews for each row execute function app.guard_reviews();
create trigger guard before insert or update on public.scores for each row execute function app.guard_reviews();
/* "waiting" until the day results go out, whatever has been decided. */
create function app.my_result(p_application uuid) returns text language sql stable security definer set search_path = '' as
$$ select case when d.state <> 'released' then 'waiting' else coalesce(r.decision::text, 'no') end from public.applications a join public.drives d on d.id = a.drive_id left join public.reviews r on r.application_id = a.id where a.id = p_application and a.person_id = app.me() $$;
create function app.slot_room(of_slot uuid) returns integer language sql stable security definer set search_path = '' as
$$ select greatest(s.room_for - (select count(*) from public.applications a where a.slot_id = s.id), 0)::integer from public.slots s where s.id = of_slot $$;

-- Certificates -----------------------------------------------------------------------------------------------------
create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16)),
  event_id uuid not null references public.events on delete restrict,
  rsvp_id uuid references public.rsvps on delete set null,
  person_id uuid references public.people on delete set null,
  name text not null check (length(name) between 1 and 80),
  kind text not null default 'attended' check (kind in ('attended', 'won', 'spoke', 'organised', 'volunteered')),
  /* Only for winners: "First place". */
  detail text check (length(detail) <= 80),
  issued_at timestamptz not null default now(),
  issued_by uuid references public.people on delete set null,
  revoked_at timestamptz,
  unique (rsvp_id, kind)
);
/* A certificate made from an RSVP belongs to that event and that person. */
create function app.guard_certificates() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if app.is_system() then return new; end if;
  new.issued_by := app.me();
  if new.rsvp_id is not null then
    select person_id into new.person_id from public.rsvps where id = new.rsvp_id and event_id = new.event_id;
    if not found then raise exception 'not_allowed'; end if;
  end if;
  return new;
end $$;
create trigger guard before insert on public.certificates for each row execute function app.guard_certificates();
/* Anyone with the code can check one certificate. Nobody can list them. */
create function app.verify_certificate(p_code text) returns jsonb language sql stable security definer set search_path = '' as
$$ select jsonb_build_object('name', c.name, 'kind', c.kind, 'detail', c.detail, 'issuedAt', c.issued_at, 'revoked', c.revoked_at is not null, 'event', jsonb_build_object('title', e.title, 'slug', e.slug, 'startsAt', e.starts_at, 'endsAt', e.ends_at, 'precision', e.precision, 'venue', e.venue))
   from public.certificates c join public.events e on e.id = c.event_id where c.code = upper(btrim(p_code)) $$;
/* One for everybody who was checked in and doesn't have one yet. Safe to press twice. */
create function app.issue_attendance(p_event uuid) returns integer language plpgsql security definer set search_path = '' as $$
declare e public.events; c record; n integer := 0;
begin
  if not app.runs_event(p_event) then raise exception 'not_allowed'; end if;
  select * into e from public.events where id = p_event;
  if e.ends_at > now() or e.state <> 'published' then raise exception 'not_over_yet'; end if;
  for c in insert into public.certificates (event_id, rsvp_id, person_id, name, kind, issued_by)
    select r.event_id, r.id, r.person_id, r.name, 'attended', app.me() from public.rsvps r where r.event_id = p_event and r.checked_in_at is not null and r.email is not null
    on conflict (rsvp_id, kind) do nothing returning * loop
    n := n + 1;
    perform app.queue_mail((select email from public.rsvps where id = c.rsvp_id), 'certificate', jsonb_build_object('name', c.name, 'title', e.title, 'code', c.code), 'certificate:' || c.id);
  end loop;
  return n;
end $$;
/* Taking one back leaves the name on its page. This is for somebody who wants the name gone. */
create function app.delete_certificate(p_certificate uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not app.at_least('core') then raise exception 'not_allowed'; end if;
  delete from public.certificates where id = p_certificate;
  if not found then return false; end if;
  delete from public.mail_queue where dedupe_key = 'certificate:' || p_certificate;
  return true;
end $$;

-- Sponsors ---------------------------------------------------------------------------------------------------------
create table public.sponsors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 100),
  contact_name text check (length(contact_name) <= 80),
  contact_email text check (length(contact_email) <= 160),
  stage public.sponsor_stage not null default 'to_ask',
  event_id uuid references public.events on delete set null,
  owner_id uuid references public.people on delete set null,
  amount_paise bigint check (amount_paise >= 0),
  in_kind text check (length(in_kind) <= 200),
  next_step text check (length(next_step) <= 200),
  next_on date,
  notes text check (length(notes) <= 4000),
  created_at timestamptz not null default now()
);
create table public.sponsor_promises (
  id uuid primary key default gen_random_uuid(),
  sponsor_id uuid not null references public.sponsors on delete cascade,
  what text not null check (length(what) between 1 and 200),
  due_on date,
  done_at timestamptz
);

-- Tasks and meetings -------------------------------------------------------------------------------------------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 140),
  details text check (length(details) <= 4000),
  /* Null means the whole chapter. */
  domain text,
  event_id uuid references public.events on delete set null,
  owner_id uuid references public.people on delete set null,
  due_on date,
  state public.task_state not null default 'todo',
  created_by uuid references public.people on delete set null default app.me(),
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index on public.tasks (state, due_on);
create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 140),
  domain text,
  starts_at timestamptz not null,
  place text check (length(place) <= 500),
  agenda text check (length(agenda) <= 4000),
  notes text check (length(notes) <= 10000),
  created_by uuid references public.people on delete set null default app.me(),
  created_at timestamptz not null default now()
);
create table public.meeting_people (
  meeting_id uuid not null references public.meetings on delete cascade,
  person_id uuid not null references public.people on delete cascade,
  primary key (meeting_id, person_id)
);
/* Members see their own domain and whatever is for everyone. */
create function app.in_domain(of_domain text) returns boolean language sql stable security definer set search_path = '' as
$$ select app.at_least('core') or (app.at_least('member') and (of_domain is null or of_domain = app.my_domain())) $$;
/* Whole-chapter items belong to the core team. */
create function app.guard_tasks() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if app.is_system() then return new; end if;
  if tg_op = 'INSERT' then new.created_by := app.me(); new.created_at := now(); new.done_at := null; else
    new.id := old.id; new.created_by := old.created_by; new.created_at := old.created_at; new.done_at := old.done_at;
    /* A lead can't push a task into a domain they don't run. */
    if new.domain is distinct from old.domain and not app.leads(new.domain) then raise exception 'not_allowed'; end if;
    /* A member with a task may only move it along. */
    if not app.leads(old.domain) and (new.title, new.details, new.domain, new.event_id, new.owner_id, new.due_on) is distinct from (old.title, old.details, old.domain, old.event_id, old.owner_id, old.due_on) then raise exception 'not_allowed'; end if;
  end if;
  /* Leads hand tasks to people in their own domain, the core team to anyone approved. */
  if new.owner_id is not null and (tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id) and not exists (
    select from public.people p where p.id = new.owner_id and p.status = 'approved' and (app.at_least('core') or p.domain = app.my_domain())) then raise exception 'not_allowed'; end if;
  new.done_at := case when new.state = 'done' then coalesce(new.done_at, now()) end;
  return new;
end $$;
create trigger guard before insert or update on public.tasks for each row execute function app.guard_tasks();

-- Money. Records only: nothing is paid through the site. -------------------------------------------------------------
create table public.budgets (event_id uuid primary key references public.events on delete cascade, planned_paise bigint not null check (planned_paise >= 0), notes text check (length(notes) <= 2000));
create table public.bills (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events on delete restrict,
  title text not null check (length(title) between 1 and 140),
  amount_paise bigint not null check (amount_paise > 0),
  spent_on date not null,
  paid_by uuid references public.people on delete set null,
  paid_by_name text check (length(paid_by_name) <= 80),
  state public.bill_state not null default 'to_pay_back',
  /* A path in the private `bills` bucket. Unique, so nobody can point their own bill at another event's file. */
  file_path text unique check (length(file_path) <= 300 and file_path ~ '^[A-Za-z0-9/_.-]+$' and file_path !~ '\.\.'),
  added_by uuid references public.people on delete set null default app.me(),
  created_at timestamptz not null default now()
);
create trigger stamp before insert or update on public.bills for each row execute function app.stamp('added_by');
create trigger stamp before insert or update on public.meetings for each row execute function app.stamp('created_by');

-- Terms and handover -------------------------------------------------------------------------------------------------
create table public.terms (id uuid primary key default gen_random_uuid(), name text not null unique check (length(name) between 4 and 20), started_at timestamptz not null default now(), ended_at timestamptz);
create unique index one_open_term on public.terms ((true)) where ended_at is null;
create table public.term_people (
  term_id uuid not null references public.terms on delete cascade,
  person_id uuid not null references public.people on delete cascade,
  name text not null, role_title text not null, domain text, access public.access_level not null,
  primary key (term_id, person_id)
);
/* Closes this year and opens the next. The new president must already be approved and have signed in once, or nobody could get back in. */
create function app.hand_over(p_term text, p_president uuid, p_leaving uuid[]) returns jsonb language plpgsql security definer set search_path = '' as $$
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
  update public.people set status = 'alumni', access = 'guest' where id = any (p_leaving) and status = 'approved';
  get diagnostics n = row_count;
  update public.people set year = least(year + 1, 4) where status = 'approved' and year is not null;
  return jsonb_build_object('left', n);
end $$;

do $$ declare t text; begin
  foreach t in array array['drives', 'certificates', 'sponsors', 'tasks', 'meetings', 'budgets', 'bills', 'terms'] loop
    execute format('create trigger log after insert or update or delete on public.%I for each row execute function app.log_change()', t);
  end loop;
  foreach t in array array['drives', 'slots', 'applications', 'reviews', 'scores', 'certificates', 'sponsors', 'sponsor_promises', 'tasks', 'meetings', 'meeting_people', 'budgets', 'bills', 'terms', 'term_people'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create policy "open drives are public" on public.drives for select to anon, authenticated using (state <> 'draft');
create policy "team sees drives" on public.drives for select to authenticated using (app.at_least('lead'));
create policy "core runs drives" on public.drives for insert to authenticated with check (app.at_least('core') and state <> 'released');
create policy "core edits drives" on public.drives for update to authenticated using (app.at_least('core') and state <> 'released') with check (app.at_least('core') and state <> 'released');
create policy "core deletes drafts" on public.drives for delete to authenticated using (app.at_least('core') and state = 'draft');
create policy "see slots for your interview" on public.slots for select to authenticated using (app.leads(domain) or exists (select from public.applications a where a.person_id = app.me() and a.drive_id = slots.drive_id and a.domain = slots.domain and a.stage = 'interview'));
create policy "leads run slots" on public.slots for all to authenticated using (app.leads(domain)) with check (app.leads(domain));
create policy "own application" on public.applications for select to authenticated using (person_id = app.me());
/* A name to go with the application, for people who aren't in the lead's domain yet. */
create policy "leads see who applied to them" on public.people for select to authenticated using (id in (select app.my_applicants()));
create policy "reviewers see applications" on public.applications for select to authenticated using (person_id <> (select app.me()) and ((select app.at_least('core')) or domain = (select app.lead_of())));
create policy "reviewers see decisions" on public.reviews for select to authenticated using (application_id in (select app.my_reviews()));
create policy "reviewers decide" on public.reviews for insert to authenticated with check (app.reviews_application(application_id));
create policy "reviewers change decisions" on public.reviews for update to authenticated using (app.reviews_application(application_id)) with check (app.reviews_application(application_id));
create policy "reviewers see scores" on public.scores for select to authenticated using (application_id in (select app.my_reviews()));
create policy "reviewers score" on public.scores for insert to authenticated with check (app.reviews_application(application_id) and by_person = app.me());
create policy "reviewers change their score" on public.scores for update to authenticated using (by_person = app.me()) with check (app.reviews_application(application_id) and by_person = app.me());

create policy "own certificates" on public.certificates for select to authenticated using (person_id = app.me());
create policy "team runs certificates" on public.certificates for all to authenticated using (app.runs_event(event_id)) with check (app.runs_event(event_id));

create policy "sponsor team" on public.sponsors for all to authenticated using (app.leads('sponsorships')) with check (app.leads('sponsorships'));
create policy "sponsor team" on public.sponsor_promises for all to authenticated using (app.leads('sponsorships')) with check (app.leads('sponsorships'));

create policy "see your tasks" on public.tasks for select to authenticated using (app.in_domain(domain) or (app.at_least('member') and owner_id = app.me()));
create policy "leads add tasks" on public.tasks for insert to authenticated with check (app.leads(domain));
create policy "move tasks along" on public.tasks for update to authenticated using (app.leads(domain) or (app.at_least('member') and owner_id = app.me())) with check (app.leads(domain) or (app.at_least('member') and owner_id = app.me()));
create policy "leads delete tasks" on public.tasks for delete to authenticated using (app.leads(domain));
create policy "see your meetings" on public.meetings for select to authenticated using (app.in_domain(domain));
create policy "leads run meetings" on public.meetings for all to authenticated using (app.leads(domain)) with check (app.leads(domain));
create policy "see who came" on public.meeting_people for select to authenticated using (exists (select from public.meetings m where m.id = meeting_id));
create policy "leads mark who came" on public.meeting_people for all to authenticated using (exists (select from public.meetings m where m.id = meeting_id and app.leads(m.domain))) with check (exists (select from public.meetings m where m.id = meeting_id and app.leads(m.domain)));

create policy "event team sees money" on public.budgets for select to authenticated using (app.runs_event(event_id));
create policy "core sets budgets" on public.budgets for all to authenticated using (app.at_least('core')) with check (app.at_least('core'));
create policy "event team sees bills" on public.bills for select to authenticated using (app.at_least('core') or app.runs_event(event_id));
create policy "event team adds bills" on public.bills for insert to authenticated with check (app.at_least('core') or (app.runs_event(event_id) and state <> 'paid_back'));
create policy "core runs bills" on public.bills for update to authenticated using (app.at_least('core')) with check (app.at_least('core'));
create policy "core deletes bills" on public.bills for delete to authenticated using (app.at_least('core'));
create policy "team sees terms" on public.terms for select to authenticated using (app.at_least('core'));
create policy "president runs terms" on public.terms for all to authenticated using (app.at_least('president')) with check (app.at_least('president'));
create policy "team sees past teams" on public.term_people for select to authenticated using (app.at_least('core'));

revoke all on public.drives, public.slots, public.applications, public.reviews, public.scores, public.certificates, public.sponsors, public.sponsor_promises, public.tasks, public.meetings, public.meeting_people, public.budgets, public.bills, public.terms, public.term_people from anon, authenticated;
grant select on public.drives to anon, authenticated;
grant insert (slug, title, intro, opens_at, closes_at, domains, questions, state), update (slug, title, intro, opens_at, closes_at, domains, questions, state), delete on public.drives to authenticated;
grant select on public.applications, public.term_people to authenticated;
grant select, insert, update, delete on public.slots, public.sponsors, public.sponsor_promises, public.tasks, public.meetings, public.meeting_people, public.budgets, public.bills to authenticated;
/* Past years can be renamed, never deleted. app.hand_over opens and closes them. */
grant select, insert (name), update (name) on public.terms to authenticated;
grant select, insert, update on public.reviews, public.scores to authenticated;
grant select, insert (event_id, rsvp_id, person_id, name, kind, detail, issued_by), update (name, kind, detail, revoked_at) on public.certificates to authenticated;

revoke all on all functions in schema app from public;
grant execute on function app.verify_certificate(text) to anon, authenticated;
grant execute on function app.reviews_application(uuid), app.my_reviews(), app.my_applicants(), app.apply(uuid, text, jsonb), app.withdraw(uuid), app.take_slot(uuid, uuid), app.invite_to_interview(uuid), app.release_results(uuid), app.my_result(uuid), app.slot_room(uuid), app.issue_attendance(uuid), app.delete_certificate(uuid), app.in_domain(text), app.hand_over(text, uuid, uuid[]) to authenticated;
