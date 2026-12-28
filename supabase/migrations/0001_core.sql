-- GFG KIIT, part 1: people, events, RSVPs, albums, messages, site content, mail, history.
-- Rules live here, not only in the screens. The app reads as `anon` or `authenticated`, so row level security always applies.
-- Helper functions sit in the schema `app`, which must NOT be added to Supabase's exposed schemas.

create schema if not exists app;
create type public.access_level as enum ('guest', 'member', 'lead', 'core', 'president');
/* new: signed in, hasn't said who they are. student: has an account and nothing more. waiting: asked to be a member. approved: a member, because a president said yes. */
create type public.person_status as enum ('new', 'student', 'waiting', 'approved', 'declined', 'alumni');
create type public.event_state as enum ('draft', 'published', 'cancelled');
create type public.rsvp_status as enum ('going', 'waitlist', 'cancelled');
create type public.message_state as enum ('new', 'open', 'done');

-- People ---------------------------------------------------------------------------------------------------------
create table public.people (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 80),
  domain text check (domain ~ '^[a-z-]{2,40}$'),
  year smallint check (year between 1 and 4),
  role_title text not null default 'Member' check (length(role_title) between 1 and 60),
  access public.access_level not null default 'guest',
  status public.person_status not null default 'new',
  /* People can write this themselves, and everyone's browser loads it, so only our own files. Unique, because replacing a photo deletes the old file, and that must be yours. */
  avatar text unique check (length(avatar) <= 300 and avatar ~ '^(/avatars/|/local-files/avatars/|https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/avatars/)[A-Za-z0-9_-]+\.[a-z0-9]+$'),
  linkedin text check (length(linkedin) <= 200 and linkedin ~ '^https://([a-z]+\.)?linkedin\.com/'),
  github text check (length(github) <= 200 and github ~ '^https://github\.com/'),
  instagram text check (length(instagram) <= 200 and instagram ~ '^https://(www\.)?instagram\.com/'),
  sort integer not null default 100,
  /* A president let this one person apply, also while applications are closed to everybody else. */
  may_apply boolean not null default false,
  approved_by uuid references public.people on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.people (status, domain);

-- KIIT emails usually contain the roll number, so they live apart and no public page can read them.
create table public.people_private (
  person_id uuid primary key references public.people on delete cascade,
  user_id uuid unique references auth.users on delete set null,
  email text not null check (email = lower(email) and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'),
  phone text check (length(phone) <= 20),
  unique (email)
);

-- Becoming a member ------------------------------------------------------------------------------------------------
/* One row, for the whole chapter. Closed to begin with: then only the people a president picked can apply. */
create table public.membership (one boolean primary key default true check (one), open_to_everyone boolean not null default false);
insert into public.membership default values;
/* What somebody wrote when they asked. The domain they asked for is on their row in people. */
create table public.member_requests (
  person_id uuid primary key references public.people on delete cascade,
  why text not null check (length(btrim(why)) between 1 and 1000),
  made text check (length(made) <= 600),
  asked_at timestamptz not null default now()
);

-- Who is asking --------------------------------------------------------------------------------------------------
-- The site's own server work runs with neither role set, and is trusted. Any role not named here is not.
create function app.is_system() returns boolean language sql stable set search_path = '' as
$$ select coalesce(current_setting('role', true), '') in ('none', 'postgres', 'service_role', 'supabase_admin') $$;
create function app.me() returns uuid language sql stable security definer set search_path = '' as
$$ select person_id from public.people_private where user_id = auth.uid() $$;
create function app.my_access() returns public.access_level language sql stable security definer set search_path = '' as
$$ select coalesce((select p.access from public.people p where p.id = app.me() and p.status = 'approved'), 'guest') $$;
create function app.my_domain() returns text language sql stable security definer set search_path = '' as
$$ select p.domain from public.people p where p.id = app.me() $$;
create function app.at_least(needed public.access_level) returns boolean language sql stable security definer set search_path = '' as
$$ select app.my_access() >= needed $$;
/* Core team and up, or the lead of exactly this domain. */
create function app.leads(of_domain text) returns boolean language sql stable security definer set search_path = '' as
$$ select app.at_least('core') or (app.my_access() = 'lead' and of_domain is not null and of_domain = app.my_domain()) $$;

-- Events ---------------------------------------------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
  title text not null check (length(btrim(title)) between 1 and 100),
  kind text not null check (kind in ('workshop', 'contest', 'talk', 'hackathon', 'fest')),
  domain text check (domain ~ '^[a-z-]{2,40}$'),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  precision text check (precision in ('start', 'day', 'month')),
  venue text check (length(venue) <= 120),
  summary text not null check (length(summary) between 1 and 300),
  details text[] not null default '{}',
  bring text[] not null default '{}',
  schedule jsonb not null default '[]' check (jsonb_typeof(schedule) = 'array'),
  seats integer check (seats between 1 and 5000),
  link_label text check (length(link_label) <= 60),
  link_href text check (length(link_href) <= 500 and link_href ~ '^https://'),
  state public.event_state not null default 'draft',
  rsvp_closes_at timestamptz,
  sheet_id text check (sheet_id ~ '^[A-Za-z0-9_-]{20,100}$'),
  created_by uuid references public.people on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check ((link_label is null) = (link_href is null))
);
create index on public.events (state, starts_at);
create function app.runs_event(of_event uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select app.at_least('core') or (app.my_access() = 'lead' and exists (
     select from public.events e where e.id = of_event and e.domain = app.my_domain())) $$;
/* The same two questions asked once for a whole list. A rule that calls runs_event() on each of 600 rows takes seconds. */
create function app.my_events() returns setof uuid language sql stable security definer set search_path = '' as
$$ select e.id from public.events e where app.at_least('core') or (app.my_access() = 'lead' and e.domain = app.my_domain()) $$;
create function app.lead_of() returns text language sql stable security definer set search_path = '' as
$$ select app.my_domain() where app.my_access() = 'lead' $$;

-- RSVPs ----------------------------------------------------------------------------------------------------------
create table public.rsvps (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  person_id uuid references public.people on delete set null,
  /* The pass. Long and random: whoever holds it holds the place. */
  code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  name text not null check (length(btrim(name)) between 1 and 80),
  email text check (length(email) <= 160),
  branch text check (length(branch) <= 60),
  year text check (length(year) <= 20),
  team text check (length(team) <= 40),
  status public.rsvp_status not null,
  created_at timestamptz not null default clock_timestamp(),
  checked_in_at timestamptz,
  checked_in_by uuid references public.people on delete set null
);
create unique index rsvps_one_per_email on public.rsvps (event_id, lower(email));
create index on public.rsvps (event_id, status, created_at);
create index on public.rsvps (person_id);

-- Albums ---------------------------------------------------------------------------------------------------------
create table public.albums (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
  event_id uuid unique references public.events on delete cascade,
  title text not null check (length(title) between 1 and 100),
  date_label text check (length(date_label) <= 60),
  place text check (length(place) <= 120),
  text text[] not null default '{}',
  published boolean not null default true,
  sort integer not null default 100,
  created_at timestamptz not null default now()
);
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.albums on delete cascade,
  /* "/memories/x.webp" for files in the repository, otherwise a full address from storage. */
  src text not null check (length(src) <= 400 and src ~ '^(/memories/|/local-files/photos/|https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/photos/)[A-Za-z0-9/_.-]+$' and src !~ '\.\.'),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  alt text not null default '' check (length(alt) <= 300),
  caption text check (length(caption) <= 120),
  hidden boolean not null default false,
  sort integer not null default 100,
  added_by uuid references public.people on delete set null,
  created_at timestamptz not null default now(),
  /* Deleting a photo deletes its file, so an album can only hold files from its own folder. */
  constraint photos_own_folder check (src like '/memories/%' or src like '%/photos/' || album_id || '/%')
);
create index on public.photos (album_id, sort);

-- Messages from the contact form -----------------------------------------------------------------------------------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  topic text not null check (length(topic) <= 40),
  name text not null check (length(name) between 1 and 80),
  email text not null check (length(email) <= 160),
  extra_label text check (length(extra_label) <= 80),
  extra text check (length(extra) <= 200),
  body text not null check (length(body) between 1 and 1500),
  state public.message_state not null default 'new',
  owner_id uuid references public.people on delete set null,
  notes text check (length(notes) <= 2000),
  created_at timestamptz not null default now()
);
create index on public.messages (state, created_at desc);

-- Site content the team edits -------------------------------------------------------------------------------------
create table public.alumni (
  id uuid primary key default gen_random_uuid(),
  person_id uuid references public.people on delete set null,
  name text not null check (length(name) between 1 and 80),
  avatar text check (length(avatar) <= 300),
  batch integer not null check (batch between 2020 and 2100),
  then_role text not null check (length(then_role) <= 80),
  now_role text not null check (length(now_role) <= 120),
  achievement text not null check (length(achievement) <= 200),
  /* We only show people who said yes. */
  consent boolean not null default false,
  published boolean not null default false,
  sort integer not null default 100,
  check (not published or consent)
);
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(name) between 1 and 80),
  logo text not null check (length(logo) <= 300),
  scale real not null default 1 check (scale between 0.4 and 2),
  sort integer not null default 100
);
/* Small public blocks: "goals", "product_numbers". The app checks each one's shape. */
create table public.site_blocks (key text primary key check (key ~ '^[a-z_]{2,40}$'), value jsonb not null, updated_at timestamptz not null default now());

-- The system's own tables ------------------------------------------------------------------------------------------
create table public.mail_queue (
  id bigint generated always as identity primary key,
  to_email text not null check (length(to_email) <= 160),
  /* The template's name in src/lib/mail. The words live in code, the facts in `payload`. */
  kind text not null check (length(kind) <= 40),
  payload jsonb not null default '{}',
  /* The same key never queues twice. */
  dedupe_key text unique,
  send_after timestamptz not null default now(),
  sent_at timestamptz,
  tries smallint not null default 0,
  last_error text,
  created_at timestamptz not null default now()
);
create index mail_waiting on public.mail_queue (send_after) where sent_at is null;
create table public.history_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  person_id uuid references public.people on delete set null,
  action text not null,
  table_name text not null,
  row_id text,
  label text,
  /* Names of the columns that changed, never their values. */
  changed text[] not null default '{}'
);
create index on public.history_log (at desc);
create table public.rate_hits (key text not null, bucket timestamptz not null, hits integer not null default 1, primary key (key, bucket));

create function app.queue_mail(p_to text, p_kind text, p_payload jsonb, p_key text default null, p_after timestamptz default now()) returns void
language sql security definer set search_path = '' as
$$ insert into public.mail_queue (to_email, kind, payload, dedupe_key, send_after) select p_to, p_kind, p_payload, p_key, p_after where p_to is not null on conflict (dedupe_key) do nothing $$;

/* True while `p_key` has been used at most `p_max` times in this window. Keys are hashes, never raw addresses. */
create function app.rate_ok(p_key text, p_max integer, p_seconds integer) returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into public.rate_hits as r (key, bucket) values (p_key, to_timestamp(floor(extract(epoch from now()) / p_seconds) * p_seconds))
  on conflict (key, bucket) do update set hits = r.hits + 1 returning hits into n;
  return n <= p_max;
end $$;

-- Guards -----------------------------------------------------------------------------------------------------------
/* Fills in who did it and when, so nobody can sign for somebody else. The argument is the column. */
create function app.stamp() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if app.is_system() then return new; end if;
  if tg_op = 'INSERT' then return jsonb_populate_record(new, jsonb_build_object(tg_argv[0], app.me(), 'created_at', now())); end if;
  return jsonb_populate_record(new, jsonb_build_object('id', old.id, tg_argv[0], to_jsonb(old) -> tg_argv[0], 'created_at', to_jsonb(old) -> 'created_at'));
end $$;
create trigger stamp before insert or update on public.photos for each row execute function app.stamp('added_by');

/* Row level security says which rows. This says which columns, for people.
   Not security definer on purpose: current_user is then the person's role for a direct write, and the owner inside our own functions, which have already checked. */
create function app.guard_people() returns trigger language plpgsql set search_path = '' as $$
declare mine public.access_level; self boolean;
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  mine := app.my_access(); self := new.id is not distinct from app.me();
  if tg_op = 'INSERT' then
    if mine <> 'president' then raise exception 'not_allowed'; end if;
    if new.status = 'approved' then new.approved_by := app.me(); new.approved_at := now(); if new.access = 'guest' then new.access := 'member'; end if; end if;
    return new;
  end if;
  new.id := old.id; new.created_at := old.created_at; new.approved_by := old.approved_by; new.approved_at := old.approved_at;
  if (new.access, new.may_apply) is distinct from (old.access, old.may_apply) and mine <> 'president' then raise exception 'not_allowed'; end if;
  if (new.role_title, new.sort) is distinct from (old.role_title, old.sort) and mine < 'core' then raise exception 'not_allowed'; end if;
  if not self and mine <> 'president' and old.access >= mine then raise exception 'not_allowed'; end if;
  if self and mine < 'core' then
    /* What a president approved stays what they approved. Before that, app.ask_to_join() sets the domain. */
    if new.name is distinct from old.name and old.status in ('approved', 'alumni') then raise exception 'name_is_fixed'; end if;
    if new.domain is distinct from old.domain then raise exception 'domain_is_fixed'; end if;
  end if;
  /* Only a president decides who is in and who isn't. All anyone can do alone is finish the welcome page. */
  if new.status <> old.status then
    if mine <> 'president' and not (self and old.status = 'new' and new.status = 'student') then raise exception 'not_allowed'; end if;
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
create trigger guard before insert or update on public.people for each row execute function app.guard_people();

/* The lock makes two presidents who step down at the same moment go one after the other, so the second one is refused. */
create function app.keep_a_president() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(7012026);
  if not exists (select from public.people where access = 'president' and status = 'approved' and id <> old.id) then raise exception 'last_president'; end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger keep_a_president before update on public.people for each row when (old.access = 'president' and old.status = 'approved' and (new.access <> 'president' or new.status <> 'approved')) execute function app.keep_a_president();
create trigger keep_a_president_delete before delete on public.people for each row when (old.access = 'president' and old.status = 'approved') execute function app.keep_a_president();

create function app.guard_events() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if app.is_system() then return new; end if;
  if tg_op = 'INSERT' then new.created_by := app.me(); new.created_at := now(); else new.id := old.id; new.created_by := old.created_by; new.created_at := old.created_at; end if;
  /* A lead can't move an event into a domain they don't run. */
  if app.my_access() = 'lead' and not app.leads(new.domain) then raise exception 'not_your_domain'; end if;
  return new;
end $$;
create trigger guard before insert or update on public.events for each row execute function app.guard_events();

create function app.log_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb := case when tg_op = 'INSERT' then '{}' else to_jsonb(old) end; n jsonb := case when tg_op = 'DELETE' then '{}' else to_jsonb(new) end; r jsonb := case when tg_op = 'DELETE' then o else n end; cols text[] := '{}';
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(key order by key), '{}') into cols from jsonb_each(n) where o -> key is distinct from value;
    if cols = '{}' then return null; end if;
  end if;
  insert into public.history_log (person_id, action, table_name, row_id, label, changed)
  values (app.me(), lower(tg_op), tg_table_name, coalesce(r ->> 'id', r ->> 'key', r ->> 'event_id'), left(coalesce(r ->> 'title', case when tg_table_name in ('people', 'companies', 'alumni', 'sponsors') then r ->> 'name' end), 100), cols);
  /* A medal often goes because its owner asked, so the name leaves the history too. */
  if tg_op = 'DELETE' and tg_table_name = 'alumni' then update public.history_log set label = null where table_name = 'alumni' and row_id = r ->> 'id'; end if;
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['people', 'events', 'albums', 'photos', 'messages', 'alumni', 'companies', 'site_blocks', 'membership'] loop
    execute format('create trigger log after insert or update or delete on public.%I for each row execute function app.log_change()', t);
  end loop;
end $$;

-- Sign-in ----------------------------------------------------------------------------------------------------------
/* Called by the server after Google has confirmed the address. Someone the team added beforehand is matched by email. */
create function app.arrive(p_user uuid, p_email text, p_name text) returns uuid language plpgsql security definer set search_path = '' as $$
declare who uuid; mail text := lower(btrim(p_email));
begin
  if not app.is_system() then raise exception 'not_allowed'; end if;
  /* Two tabs signing in at once must not make two people. */
  perform pg_advisory_xact_lock(hashtextextended(mail, 0));
  select person_id into who from public.people_private where user_id = p_user;
  if who is not null then return who; end if;
  select person_id into who from public.people_private where email = mail for update;
  if who is not null then
    update public.people_private set user_id = p_user where person_id = who;
    return who;
  end if;
  if coalesce(mail, '') !~ '@([a-z0-9-]+\.)?kiit\.ac\.in$' then raise exception 'not_kiit'; end if;
  /* College accounts often carry the roll number in the name. */
  insert into public.people (name) values (left(coalesce(nullif(btrim(regexp_replace(p_name, '[0-9_\s]+', ' ', 'g')), ''), 'New member'), 80)) returning id into who;
  insert into public.people_private (person_id, user_id, email) values (who, p_user, mail);
  return who;
end $$;

/* May this person ask to be a member right now? */
create function app.may_apply() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select from public.people p where p.id = app.me() and p.status in ('student', 'declined') and (p.may_apply or (select m.open_to_everyone from public.membership m))) $$;
/* Asks, or changes what was asked while nobody has decided. It makes nobody a member: only a president does that. */
create function app.ask_to_join(p_domain text, p_why text, p_made text) returns void language plpgsql security definer set search_path = '' as $$
declare who uuid := app.me(); now_is public.person_status;
begin
  if who is null then raise exception 'sign_in_needed'; end if;
  /* The lock makes a president's answer and a late edit go one after the other. */
  select status into now_is from public.people where id = who for update;
  if now_is = 'approved' then raise exception 'already_member'; end if;
  if now_is <> 'waiting' and not app.may_apply() then raise exception 'applications_closed'; end if;
  if p_domain is null then raise exception 'bad_domain'; end if;
  insert into public.member_requests (person_id, why, made) values (who, btrim(p_why), nullif(btrim(p_made), ''))
    on conflict (person_id) do update set why = excluded.why, made = excluded.made, asked_at = case when now_is = 'waiting' then member_requests.asked_at else now() end;
  update public.people set domain = p_domain, status = 'waiting' where id = who;
end $$;
create function app.stop_asking() returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.people set status = 'student', domain = null where id = app.me() and status = 'waiting';
  if not found then raise exception 'not_allowed'; end if;
  delete from public.member_requests where person_id = app.me();
end $$;

/* Removes the person and everything that names them. Counts stay, names go. */
create function app.forget_person(p_person uuid) returns void language plpgsql security definer set search_path = '' as $$
declare mail text := (select email from public.people_private where person_id = p_person);
begin
  if not app.is_system() then raise exception 'not_allowed'; end if;
  /* Events first, in one order, as booking does. */
  perform from public.events e where e.id in (select event_id from public.rsvps where person_id = p_person) order by e.id for update;
  update public.rsvps r set status = 'cancelled' from public.events e where e.id = r.event_id and r.person_id = p_person and e.ends_at > now() and r.status <> 'cancelled';
  update public.rsvps set name = 'Deleted account', email = null, branch = null, year = null, team = null, code = replace(gen_random_uuid()::text, '-', '') where person_id = p_person;
  delete from public.mail_queue where to_email = mail;
  delete from public.people where id = p_person;
  update public.history_log set label = null where table_name = 'people' and row_id = p_person::text;
end $$;

/* The same for one place, when somebody asks. The core team does this by hand. Returns the event, so its Sheet can follow. */
create function app.forget_rsvp(p_rsvp uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare r public.rsvps; e public.events;
begin
  if not app.at_least('core') then raise exception 'not_allowed'; end if;
  select x.* into e from public.events x where x.id = (select event_id from public.rsvps where id = p_rsvp) for update;
  select * into r from public.rsvps where id = p_rsvp and email is not null for update;
  if r.id is null then return null; end if;
  update public.rsvps set status = 'cancelled' where id = r.id and status <> 'cancelled' and e.ends_at > now();
  update public.rsvps set name = 'Details removed', email = null, branch = null, year = null, team = null, person_id = null, code = replace(gen_random_uuid()::text, '-', '') where id = r.id;
  /* Only this event's mail: the same address may be waiting for something else. */
  delete from public.mail_queue where lower(to_email) = lower(r.email) and (payload ->> 'slug' = e.slug or payload ->> 'title' = e.title);
  return e.id;
end $$;

-- Seats ------------------------------------------------------------------------------------------------------------
create function app.pass_facts(e public.events, r public.rsvps) returns jsonb language sql immutable set search_path = '' as
$$ select jsonb_build_object('name', r.name, 'code', r.code, 'title', e.title, 'slug', e.slug, 'startsAt', e.starts_at, 'endsAt', e.ends_at, 'venue', e.venue, 'status', r.status) $$;

/* Gives free seats to the waitlist, first come first served. */
create function app.fill_seats(p_event uuid) returns void language plpgsql security definer set search_path = '' as $$
declare e public.events; r public.rsvps; free integer;
begin
  select * into e from public.events where id = p_event for update;
  if e.state <> 'published' or e.ends_at <= now() then return; end if;
  free := case when e.seats is null then 100000 else e.seats - (select count(*) from public.rsvps where event_id = p_event and status = 'going') end;
  for r in select * from public.rsvps where event_id = p_event and status = 'waitlist' order by created_at limit greatest(free, 0) loop
    update public.rsvps set status = 'going' where id = r.id returning * into r;
    perform app.queue_mail(r.email, 'rsvp_promoted', app.pass_facts(e, r), 'promoted:' || r.id || ':' || r.code);
  end loop;
end $$;
create function app.seats_changed() returns trigger language plpgsql security definer set search_path = '' as $$ begin perform app.fill_seats(new.id); return null; end $$;
create trigger refill after update of seats, state on public.events for each row when (new.seats is distinct from old.seats or new.state <> old.state) execute function app.seats_changed();
/* Whoever booked hears about a new start or place. A mail still waiting reads the event again when it leaves, so one is enough. */
create function app.event_moved() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.queue_mail(r.email, 'event_moved', app.pass_facts(new, r), 'moved:' || r.id || ':' || r.code || ':' || extract(epoch from clock_timestamp()))
    from public.rsvps r where r.event_id = new.id and r.status in ('going', 'waitlist')
      and not exists (select from public.mail_queue q where q.kind = 'event_moved' and q.sent_at is null and q.tries < 5 and q.payload ->> 'code' = r.code);
  return null;
end $$;
create trigger moved after update of starts_at, venue on public.events for each row
  when (old.state = 'published' and new.state = 'published' and new.ends_at > now() and (new.starts_at <> old.starts_at or lower(btrim(coalesce(new.venue, ''))) <> lower(btrim(coalesce(old.venue, '')))))
  execute function app.event_moved();
create function app.rsvp_left() returns trigger language plpgsql security definer set search_path = '' as $$ begin perform app.fill_seats(old.event_id); return null; end $$;
create trigger refill after update of status on public.rsvps for each row when (old.status = 'going' and new.status = 'cancelled') execute function app.rsvp_left();

/* Errors the app turns into sentences: event_closed, sign_in_needed, not_kiit. */
create function app.book(p_event uuid, p_branch text, p_year text, p_team text) returns public.rsvps language plpgsql security definer set search_path = '' as $$
declare e public.events; r public.rsvps; who uuid := app.me(); mail text; who_is text; taken integer; next_status public.rsvp_status;
begin
  /* Every seat belongs to an account, and only a KIIT address gets one. */
  if who is null then raise exception 'sign_in_needed'; end if;
  /* The lock is what stops two people taking the last seat. */
  select * into e from public.events where id = p_event for update;
  if e.id is null or e.state <> 'published' or now() >= e.ends_at or now() >= coalesce(e.rsvp_closes_at, e.ends_at) then raise exception 'event_closed'; end if;
  /* The address and the name are the account's own, whatever was typed. */
  select v.email, p.name into mail, who_is from public.people p join public.people_private v on v.person_id = p.id where p.id = who;
  if coalesce(mail, '') !~ '@([a-z0-9-]+\.)?kiit\.ac\.in$' then raise exception 'not_kiit'; end if;
  select * into r from public.rsvps where event_id = p_event and (person_id = who or lower(email) = mail) order by (person_id is not distinct from who) desc limit 1;
  if r.id is not null and r.status <> 'cancelled' then return r; end if;
  select count(*) into taken from public.rsvps where event_id = p_event and status = 'going';
  next_status := case when e.seats is null or taken < e.seats then 'going' else 'waitlist' end;
  if r.id is null then
    insert into public.rsvps (event_id, person_id, name, email, branch, year, team, status) values (p_event, who, who_is, mail, p_branch, p_year, p_team, next_status) returning * into r;
  else
    update public.rsvps set person_id = who, name = who_is, branch = p_branch, year = p_year, team = p_team, status = next_status, created_at = clock_timestamp(), checked_in_at = null, checked_in_by = null, code = replace(gen_random_uuid()::text, '-', '') where id = r.id returning * into r;
  end if;
  perform app.queue_mail(r.email, case when r.status = 'going' then 'rsvp_going' else 'rsvp_waitlist' end, app.pass_facts(e, r), 'rsvp:' || r.id || ':' || r.code);
  return r;
end $$;

/* The person it belongs to, or the event's team. */
create function app.cancel_rsvp(p_code text) returns public.rsvps language plpgsql security definer set search_path = '' as $$
declare r public.rsvps; e public.events;
begin
  select * into r from public.rsvps where code = p_code;
  if r.id is null then raise exception 'unknown_pass'; end if;
  if not (app.is_system() or coalesce(r.person_id = app.me(), false) or app.runs_event(r.event_id)) then raise exception 'not_allowed'; end if;
  select * into e from public.events where id = r.event_id for update;
  if e.ends_at <= now() then raise exception 'event_closed'; end if;
  select * into r from public.rsvps where code = p_code for update;
  if r.checked_in_at is not null then raise exception 'already_checked_in'; end if;
  if r.status <> 'cancelled' then update public.rsvps set status = 'cancelled' where id = r.id returning * into r; end if;
  return r;
end $$;

create function app.check_in(p_event uuid, p_code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.rsvps; again boolean;
begin
  if not app.runs_event(p_event) then raise exception 'not_allowed'; end if;
  select * into r from public.rsvps where code = p_code for update;
  if r.id is null then return jsonb_build_object('result', 'unknown'); end if;
  if r.event_id is distinct from p_event then return jsonb_build_object('result', 'wrong_event'); end if;
  if r.status <> 'going' then return jsonb_build_object('result', r.status, 'name', r.name); end if;
  again := r.checked_in_at is not null;
  if not again then update public.rsvps set checked_in_at = now(), checked_in_by = app.me() where id = r.id returning * into r; end if;
  return jsonb_build_object('result', case when again then 'already' else 'ok' end, 'id', r.id, 'name', r.name, 'year', r.year, 'branch', r.branch, 'team', r.team, 'at', r.checked_in_at);
end $$;
create function app.undo_check_in(p_rsvp uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.runs_event((select event_id from public.rsvps where id = p_rsvp)) then raise exception 'not_allowed'; end if;
  update public.rsvps set checked_in_at = null, checked_in_by = null where id = p_rsvp;
end $$;

-- Row level security -----------------------------------------------------------------------------------------------
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop execute format('alter table public.%I enable row level security', t); end loop;
end $$;

create policy "approved people are public" on public.people for select to anon, authenticated using (status = 'approved');
create policy "see yourself" on public.people for select to authenticated using (id = (select app.me()));
create policy "team sees their people" on public.people for select to authenticated using ((select app.at_least('core')) or domain = (select app.lead_of()));
create policy "edit yourself" on public.people for update to authenticated using (id = app.me()) with check (id = app.me());
create policy "team edits their people" on public.people for update to authenticated using (app.leads(domain)) with check (app.leads(domain));
create policy "president adds people" on public.people for insert to authenticated with check (app.at_least('president'));

create policy "own private details" on public.people_private for select to authenticated using (person_id = app.me() or app.at_least('core'));
/* The address decides who signs in as this person, and an added person is a member from the start. */
create policy "president adds private details" on public.people_private for insert to authenticated with check (app.at_least('president') and user_id is null);
create policy "anyone sees whether applications are open" on public.membership for select to anon, authenticated using (true);
create policy "president opens applications" on public.membership for update to authenticated using (app.at_least('president')) with check (app.at_least('president'));
create policy "own request" on public.member_requests for select to authenticated using (person_id = (select app.me()));
create policy "team reads requests" on public.member_requests for select to authenticated using ((select app.at_least('core')) or person_id in (select p.id from public.people p where p.domain = (select app.lead_of())));

create policy "published events are public" on public.events for select to anon, authenticated using (state <> 'draft');
create policy "team sees drafts" on public.events for select to authenticated using (app.at_least('lead'));
create policy "team adds events" on public.events for insert to authenticated with check (app.leads(domain));
create policy "team edits events" on public.events for update to authenticated using (app.runs_event(id)) with check (app.leads(domain));
create policy "core deletes drafts" on public.events for delete to authenticated using (app.at_least('core') and state = 'draft' and not exists (select from public.albums a join public.photos p on p.album_id = a.id where a.event_id = events.id));

create policy "own rsvps" on public.rsvps for select to authenticated using (person_id = (select app.me()));
create policy "team sees rsvps" on public.rsvps for select to authenticated using (event_id in (select app.my_events()));

create policy "albums are public" on public.albums for select to anon, authenticated using (published);
create policy "team sees albums" on public.albums for select to authenticated using (app.at_least('lead'));
create policy "team adds albums" on public.albums for insert to authenticated with check (case when event_id is null then app.at_least('core') else app.runs_event(event_id) end);
create policy "team edits albums" on public.albums for update to authenticated using (case when event_id is null then app.at_least('core') else app.runs_event(event_id) end) with check (case when event_id is null then app.at_least('core') else app.runs_event(event_id) end);
create policy "core deletes albums" on public.albums for delete to authenticated using (app.at_least('core'));
create function app.runs_album(of_album uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select app.at_least('core') or exists (select from public.albums a where a.id = of_album and a.event_id is not null and app.runs_event(a.event_id)) $$;
create policy "photos are public" on public.photos for select to anon, authenticated using (not hidden and exists (select from public.albums a where a.id = album_id and a.published));
create policy "team sees photos" on public.photos for select to authenticated using (app.runs_album(album_id));
create policy "team adds photos" on public.photos for insert to authenticated with check (app.runs_album(album_id));
create policy "team edits photos" on public.photos for update to authenticated using (app.runs_album(album_id)) with check (app.runs_album(album_id));
create policy "team deletes photos" on public.photos for delete to authenticated using (app.runs_album(album_id));

create policy "core reads messages" on public.messages for select to authenticated using (app.at_least('core'));
create policy "core handles messages" on public.messages for update to authenticated using (app.at_least('core')) with check (app.at_least('core'));
create policy "core deletes messages" on public.messages for delete to authenticated using (app.at_least('core'));

create policy "published alumni are public" on public.alumni for select to anon, authenticated using (published);
create policy "core runs alumni" on public.alumni for all to authenticated using (app.at_least('core')) with check (app.at_least('core'));
create policy "companies are public" on public.companies for select to anon, authenticated using (true);
create policy "core runs companies" on public.companies for all to authenticated using (app.at_least('core')) with check (app.at_least('core'));
create policy "blocks are public" on public.site_blocks for select to anon, authenticated using (true);
create policy "core runs blocks" on public.site_blocks for all to authenticated using (app.at_least('core')) with check (app.at_least('core'));
create policy "president reads history" on public.history_log for select to authenticated using (app.at_least('president'));
/* mail_queue and rate_hits have no policies: nobody but the system. */

-- Grants. Supabase hands out everything by default, so start from nothing. -----------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
grant usage on schema public, app to anon, authenticated;
grant select (id, name, domain, year, role_title, status, avatar, linkedin, github, instagram, sort) on public.people to anon;
grant select on public.people to authenticated;
grant insert (name, domain, year, role_title, access, status, avatar, linkedin, github, instagram, sort) on public.people to authenticated;
grant update (name, domain, year, role_title, access, status, avatar, linkedin, github, instagram, sort, may_apply) on public.people to authenticated;
grant select on public.membership to anon, authenticated;
grant update (open_to_everyone) on public.membership to authenticated;
grant select on public.member_requests to authenticated;
grant select on public.people_private to authenticated;
grant insert (person_id, email, phone) on public.people_private to authenticated;
/* sheet_id opens a sheet full of names, so the public can't see it. */
grant select (id, slug, title, kind, domain, starts_at, ends_at, precision, venue, summary, details, bring, schedule, seats, link_label, link_href, state, rsvp_closes_at) on public.events to anon, authenticated;
grant select (created_by, created_at) on public.events to authenticated;
grant insert, update, delete on public.events to authenticated;
grant select on public.rsvps to authenticated;
grant select on public.albums, public.photos, public.companies, public.site_blocks to anon, authenticated;
grant select (id, name, avatar, batch, then_role, now_role, achievement, sort, published) on public.alumni to anon;
grant select on public.alumni to authenticated;
grant insert, update, delete on public.albums, public.photos, public.alumni, public.companies, public.site_blocks to authenticated;
grant select, delete on public.messages to authenticated;
grant update (state, owner_id, notes) on public.messages to authenticated;
grant select on public.history_log to authenticated;
create function app.event_sheet(of_event uuid) returns text language sql stable security definer set search_path = '' as
$$ select sheet_id from public.events where id = of_event and app.runs_event(of_event) $$;

/* What anyone may know about seats: how many are left, not who took them. Null means no limit, and greatest() alone would turn that into 0. */
create function app.seats_left(of_event uuid) returns integer language sql stable security definer set search_path = '' as
$$ select case when e.seats is not null then greatest(e.seats - (select count(*) from public.rsvps r where r.event_id = e.id and r.status = 'going'), 0)::integer end from public.events e where e.id = of_event and e.state = 'published' $$;

-- Nightly ----------------------------------------------------------------------------------------------------------
/* Six months after an event, its RSVPs lose their personal details. */
create function app.nightly() returns jsonb language plpgsql security definer set search_path = '' as $$
declare cleared integer;
begin
  if not app.is_system() then raise exception 'not_allowed'; end if;
  update public.rsvps r set name = 'Removed after 6 months', email = null, branch = null, year = null, team = null, person_id = null
    from public.events e where e.id = r.event_id and e.ends_at < now() - interval '6 months' and r.email is not null;
  get diagnostics cleared = row_count;
  delete from public.rate_hits where bucket < now() - interval '2 days';
  /* Sent, or stuck for so long that nobody wants it any more. */
  delete from public.mail_queue where sent_at < now() - interval '30 days' or send_after < now() - interval '30 days';
  return jsonb_build_object('rsvps_cleared', cleared);
end $$;

revoke all on all functions in schema app from public;
grant execute on function app.is_system(), app.me(), app.my_access(), app.my_domain(), app.at_least(public.access_level), app.leads(text), app.runs_event(uuid), app.runs_album(uuid), app.seats_left(uuid) to anon, authenticated;
grant execute on function app.book(uuid, text, text, text), app.cancel_rsvp(text), app.check_in(uuid, text), app.undo_check_in(uuid), app.forget_rsvp(uuid), app.event_sheet(uuid), app.my_events(), app.lead_of(), app.may_apply(), app.ask_to_join(text, text, text), app.stop_asking() to authenticated;
/* Postgres lets everyone run a new function. So every migration that adds one to `app` ends with this revoke, then its own grants. scripts/check-db.mjs checks. */
