-- GFG KIIT, part 9: past events we know only the year of, and two more kinds of event.

alter table public.events drop constraint events_precision_check, add constraint events_precision_check check (precision in ('start', 'day', 'month', 'year'));
alter table public.events drop constraint events_kind_check, add constraint events_kind_check check (kind in ('workshop', 'contest', 'talk', 'hackathon', 'fest', 'orientation', 'recruitment'));

/* Eleven more events are on the list now. Only the sentence we wrote ourselves is changed; one the team has edited stays as it is. */
update public.site_blocks set value = replace(value::text, '13 events since 2020, from CodeRush to Genesis 2K24', '24 events since 2020, from CodeRush to The Last Testcase')::jsonb where key = 'goals';
