-- GFG KIIT, part 7: what testing the fixes turned up.

/* A lead may delete a draft, and may not see money. So a budget holds the draft, as its bills do, and doesn't vanish with it. */
alter table public.budgets drop constraint budgets_event_id_fkey, add constraint budgets_event_id_fkey foreign key (event_id) references public.events on delete restrict;

/* A corrected name also belongs on a certificate that hasn't been made yet, so an event that's over counts until it has. */
create or replace function app.rename_passes() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.rsvps r set name = new.name from public.events e
    where e.id = r.event_id and r.person_id = new.id and r.email is not null and (e.ends_at > now() or not exists (select from public.certificates c where c.rsvp_id = r.id));
  return null;
end $$;

/* Whether a room is in use for this drive's interviews. A lead can't see other domains' times, and this only says yes or no. */
create function app.room_taken(p_drive uuid, p_place text, p_from timestamptz, p_minutes integer) returns boolean language sql stable security definer set search_path = '' as
$$ select app.at_least('lead') and exists (select from public.slots s where s.drive_id = p_drive and lower(btrim(s.place)) = lower(btrim(p_place)) and s.starts_at < p_from + make_interval(mins => p_minutes) and p_from < s.starts_at + make_interval(mins => s.minutes)) $$;

create or replace function app.log_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb := case when tg_op = 'INSERT' then '{}' else to_jsonb(old) end; n jsonb := case when tg_op = 'DELETE' then '{}' else to_jsonb(new) end; r jsonb := case when tg_op = 'DELETE' then o else n end; cols text[] := '{}';
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(key order by key), '{}') into cols from jsonb_each(n) where o -> key is distinct from value;
    if cols = '{}' then return null; end if;
    /* A drive opens and closes, and both are the same column. */
    if tg_table_name = 'drives' and 'state' = any (cols) then cols := cols || ('state:' || (n ->> 'state')); end if;
    /* Where somebody went, so the history can tell a no from an undo. It's one of six words and nothing they wrote. */
    if tg_table_name = 'people' and 'status' = any (cols) then cols := cols || ('status:' || (n ->> 'status')); end if;
  end if;
  insert into public.history_log (person_id, action, table_name, row_id, label, changed)
  values (app.me(), lower(tg_op), tg_table_name, coalesce(r ->> 'id', r ->> 'key', r ->> 'event_id'), left(coalesce(r ->> 'title', case when tg_table_name in ('people', 'companies', 'alumni', 'sponsors') then r ->> 'name' end), 100), cols);
  /* A medal often goes because its owner asked, so the name leaves the history too. */
  if tg_op = 'DELETE' and tg_table_name = 'alumni' then update public.history_log set label = null where table_name = 'alumni' and row_id = r ->> 'id'; end if;
  return null;
end $$;

revoke all on all functions in schema app from public;
grant execute on function app.room_taken(uuid, text, timestamptz, integer) to authenticated;
