-- =============================================================================
-- VBEATS — signing in with a username
--
-- The sign-in page takes an email or a username. With an email the browser
-- signs in with Supabase as before. With a username the site's server looks up
-- the account's email (never shown to anyone) and signs in for the visitor, so
-- the server keeps its own count of wrong passwords:
-- * sign_in_attempts: one row per username sign-in that failed, under a key
--   for the visitor's connection (a hash of the IP address, not the address)
--   and one for the account it was for. Too many in 15 minutes and username
--   sign-in waits a while (signing in with the email still works).
-- * Only the site's server reads and writes it (service role). Rows older than
--   a day are deleted as new ones come in.
--
-- Run after files 1–25. Safe to run more than once.
-- =============================================================================

create table if not exists public.sign_in_attempts (
  id bigint generated always as identity primary key,
  -- "ip:<sha-256 of the address>" or "user:<account id>"
  key text not null check (key ~ '^(ip|user):[0-9a-f-]{8,64}$'),
  created_at timestamptz not null default now()
);

create index if not exists sign_in_attempts_key_idx on public.sign_in_attempts (key, created_at desc);
create index if not exists sign_in_attempts_created_idx on public.sign_in_attempts (created_at);

alter table public.sign_in_attempts enable row level security;

revoke all on public.sign_in_attempts from public, anon, authenticated;
grant all on public.sign_in_attempts to service_role;

-- Let the API see the new table straight away.
notify pgrst, 'reload schema';
