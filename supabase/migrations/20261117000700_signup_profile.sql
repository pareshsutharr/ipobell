-- Sign-up questions (17 Nov 2026).
--
-- After choosing "investor" or "business owner" the app asks a few questions. The answers are kept on the
-- person's own profile row:
--   profiles.onboarding    { "business": { business_role, sector, revenue, timeline, wants_call },
--                            "investor": { experience, boards, interests[] } }   (each role keeps its own block)
--   profiles.onboarded_at  when the answers were last saved
-- Company name, city, phone and name go to the columns that already exist for them.
-- Additive: no existing column or row is changed. People who never answer keep the default '{}'.

alter table public.profiles add column if not exists onboarding jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists onboarded_at timestamptz;
alter table public.profiles drop constraint if exists profiles_onboarding_check;
alter table public.profiles add constraint profiles_onboarding_check
  check (jsonb_typeof(onboarding) = 'object' and pg_column_size(onboarding) < 4096);

-- The team sees who signed up and what they told us (admin panel → Sign-ups). Until now admins could read
-- profiles only through the analytics functions.
drop policy if exists "profiles: admins read" on public.profiles;
create policy "profiles: admins read" on public.profiles for select to authenticated using (public.is_admin());
create index if not exists profiles_onboarded_idx on public.profiles (onboarded_at desc) where onboarded_at is not null;
