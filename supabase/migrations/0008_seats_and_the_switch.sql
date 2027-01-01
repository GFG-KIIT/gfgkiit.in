-- GFG KIIT, part 8: a seat is a promise, and the president decides when the whole chapter's events go live.

/* Whoever books, comes. Someone still waiting may leave the line, and the event's team can free a seat from the dashboard. Deleting an account still frees everything. */
create or replace function app.cancel_rsvp(p_code text) returns public.rsvps language plpgsql security definer set search_path = '' as $$
declare r public.rsvps; e public.events; team boolean;
begin
  select * into r from public.rsvps where code = p_code;
  if r.id is null then raise exception 'unknown_pass'; end if;
  team := app.is_system() or app.runs_event(r.event_id);
  if not (team or coalesce(r.person_id = app.me(), false)) then raise exception 'not_allowed'; end if;
  select * into e from public.events where id = r.event_id for update;
  if e.ends_at <= now() then raise exception 'event_closed'; end if;
  select * into r from public.rsvps where code = p_code for update;
  if r.checked_in_at is not null then raise exception 'already_checked_in'; end if;
  /* Asked with the row locked: they may have moved up from the waitlist a moment ago. */
  if r.status = 'going' and not team then raise exception 'seat_is_final'; end if;
  if r.status <> 'cancelled' then update public.rsvps set status = 'cancelled' where id = r.id returning * into r; end if;
  return r;
end $$;

/* As before, and an event of the whole chapter's goes on the site, and comes off it, by the president's hand only. A domain's own events stay with whoever runs them. */
create or replace function app.guard_events() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if app.is_system() then return new; end if;
  if tg_op = 'INSERT' then new.created_by := app.me(); new.created_at := now(); else new.id := old.id; new.created_by := old.created_by; new.created_at := old.created_at; end if;
  /* A lead can't move an event into a domain they don't run. */
  if app.my_access() = 'lead' and not app.hosts(new.domain) then raise exception 'not_your_domain'; end if;
  if not app.at_least('president') then
    if tg_op = 'INSERT' then
      if new.domain is null and new.state <> 'draft' then raise exception 'president_only'; end if;
    elsif old.domain is null or new.domain is null then
      if (old.state = 'draft') <> (new.state = 'draft') then raise exception 'president_only'; end if;
      /* Or it could be handed to a domain first and published from there. */
      if new.state = 'draft' and old.domain is null and new.domain is not null then raise exception 'president_only'; end if;
    end if;
  end if;
  return new;
end $$;

revoke all on all functions in schema app from public;
