-- The vice president's own level. Alone in its file, because Postgres only lets a new value be used after the migration that adds it has finished.
alter type public.access_level add value 'vice_president' before 'president';
