-- Table and function permissions for the API roles.
-- Newer Supabase projects no longer grant these automatically to tables made
-- in SQL, which shows up as "permission denied for table groups".
-- Row level security still decides which rows each user can see.
-- Safe to run more than once.

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;

-- Only the server touches this table.
revoke all on public.reminders_sent from anon, authenticated;

grant execute on all functions in schema public to authenticated, service_role;

-- Server-only functions: they take any user id, so clients must not call them.
revoke execute on function public.alerts_for_user(uuid, timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.due_push_alerts(timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.event_push_targets(uuid, uuid) from public, anon, authenticated;
