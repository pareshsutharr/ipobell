-- Family IPO allotment tracker (17 Nov 2026).
--
-- Builds on the existing tracker (20261027000100). Everything here is additive: no table is dropped, no row is
-- deleted, no saved PAN or result is changed, and the checking schedule is untouched.
--
--   1. user_pans            relation, and a record of the PAN holder's permission (never filled in for old rows)
--   2. Saving a PAN         needs a real account (not a guest); at most 10 per account; old accounts keep what they have
--   3. ipo_applications     new status 'not_applied'; a short lock so one application is not looked up twice at once
--   4. registrar_issue_refs the registrar's own id for an IPO, remembered after one clear match
--   5. registrar_state      per-registrar switch, spacing between requests, and a pause after repeated failures
--   6. Helpers for the check-allotments function (service role only)
--
-- Older app versions keep working: add_pan(label, pan), add_application, reveal_pan and record_manual_result keep
-- their names and arguments. What changes for them: a guest account can no longer save a PAN, start tracking or
-- read a PAN back; it has to become a real account first (its data stays as it is).

-- ---------------------------------------------------------------------------------------------------------
-- 1. user_pans: relation and consent
-- ---------------------------------------------------------------------------------------------------------
alter table public.user_pans add column if not exists relation text;
alter table public.user_pans add column if not exists holder_confirmed boolean not null default false;
alter table public.user_pans add column if not exists consent_version text;
alter table public.user_pans add column if not exists consent_at timestamptz;

alter table public.user_pans drop constraint if exists user_pans_relation_check;
alter table public.user_pans add constraint user_pans_relation_check
  check (relation is null or relation in ('self','father','mother','brother','sister','spouse','other','custom'));
alter table public.user_pans drop constraint if exists user_pans_consent_check;
alter table public.user_pans add constraint user_pans_consent_check
  check ((holder_confirmed and consent_version is not null and consent_at is not null) or (not holder_confirmed and consent_version is null and consent_at is null));

comment on column public.user_pans.relation is 'Who this PAN belongs to, as chosen by the account owner. Null on rows saved before 17 Nov 2026.';
comment on column public.user_pans.holder_confirmed is 'The account owner confirmed that the PAN holder allowed this use. False until confirmed; never set automatically.';

-- The app may read these columns of its own rows and change only the name and the relation. Until now the whole
-- table was granted, so the encrypted PAN could be read back and the last-4 could be overwritten by the owner:
-- a column-level revoke does nothing while a table-level grant exists.
revoke select, update on public.user_pans from authenticated;
grant select (id, user_id, label, relation, pan_last4, holder_confirmed, consent_version, consent_at, created_at, updated_at) on public.user_pans to authenticated;
grant update (label, relation) on public.user_pans to authenticated;

-- The version of the consent wording shown in the app (app/src/features/applications/family.ts).
create or replace function private.pan_consent_version() returns text
language sql immutable set search_path = '' as $$ select '2026-11-17'::text $$;

-- Saving and checking PANs needs a real account. A guest keeps everything already saved and gets it back in full
-- once the account is created (the app links the guest account, so the user id does not change).
create or replace function private.require_full_account() returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_anon boolean;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select u.is_anonymous into v_anon from auth.users u where u.id = v_uid;
  if coalesce(v_anon, true) then
    raise exception 'SIGN_IN_REQUIRED' using hint = 'Create an account or sign in to save PANs and check allotment.';
  end if;
  return v_uid;
end;
$$;
revoke execute on function private.require_full_account() from public, anon, authenticated;

-- When each new PAN was saved (no PAN in here). Used only to stop one account cycling through many PANs.
create table if not exists public.pan_add_log (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists pan_add_log_user_idx on public.pan_add_log (user_id, created_at desc);
alter table public.pan_add_log enable row level security;
revoke all on public.pan_add_log from anon, authenticated;

-- One place that saves a PAN, used by both add_pan forms.
create or replace function private.save_pan(p_label text, p_pan text, p_relation text, p_holder_confirmed boolean)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := private.require_full_account();
  v_pan text := upper(regexp_replace(coalesce(p_pan, ''), '\s', '', 'g'));
  v_label text := left(trim(coalesce(p_label, '')), 40);
  v_relation text := nullif(lower(trim(coalesce(p_relation, ''))), '');
  v_hash text;
  v_id uuid;
  v_count integer;
  v_recent integer;
begin
  if v_pan !~ '^[A-Z]{5}[0-9]{4}[A-Z]$' then
    raise exception 'INVALID_PAN' using hint = 'PAN must look like ABCDE1234F';
  end if;
  if v_label = '' then raise exception 'INVALID_LABEL' using hint = 'Give this person a name.'; end if;
  if v_relation is not null and v_relation not in ('self','father','mother','brother','sister','spouse','other','custom') then
    raise exception 'INVALID_RELATION';
  end if;
  if private.pan_key() is null then raise exception 'PAN_KEY_MISSING'; end if;

  -- one save at a time per account, so two taps cannot both pass the limit
  perform pg_advisory_xact_lock(hashtextextended('pan:' || v_uid::text, 0));
  v_hash := encode(extensions.digest(v_pan || v_uid::text, 'sha256'), 'hex');

  -- The same PAN again: update the name and relation; record permission if it is given now. Never counts as new.
  select up.id into v_id from public.user_pans up where up.user_id = v_uid and up.pan_hash = v_hash;
  if v_id is not null then
    update public.user_pans up
       set label = v_label,
           relation = coalesce(v_relation, up.relation),
           holder_confirmed = up.holder_confirmed or coalesce(p_holder_confirmed, false),
           consent_version = case when up.holder_confirmed then up.consent_version when coalesce(p_holder_confirmed, false) then private.pan_consent_version() end,
           consent_at = case when up.holder_confirmed then up.consent_at when coalesce(p_holder_confirmed, false) then now() end
     where up.id = v_id;
    return v_id;
  end if;

  -- At most 10 per account. An account that already has 10 or more keeps them all and can use them; it only
  -- cannot add another until it is below 10.
  select count(*) into v_count from public.user_pans up where up.user_id = v_uid;
  if v_count >= 10 then
    raise exception 'PAN_LIMIT' using hint = 'You can save up to 10 PANs. Remove one to add another.';
  end if;

  -- Not a limit on checks. It stops an account from adding and removing PANs over and over to look up strangers.
  delete from public.pan_add_log l where l.user_id = v_uid and l.created_at < now() - interval '2 days';
  select count(*) into v_recent from public.pan_add_log l where l.user_id = v_uid and l.created_at > now() - interval '24 hours';
  if v_recent >= 20 then
    raise exception 'PAN_RATE_LIMIT' using hint = 'Too many new PANs were added today. Please try again tomorrow.';
  end if;

  insert into public.user_pans (user_id, label, relation, pan_encrypted, pan_hash, pan_last4, holder_confirmed, consent_version, consent_at)
  values (v_uid, v_label, v_relation, private.encrypt_pan(v_pan), v_hash, right(v_pan, 4),
          coalesce(p_holder_confirmed, false),
          case when coalesce(p_holder_confirmed, false) then private.pan_consent_version() end,
          case when coalesce(p_holder_confirmed, false) then now() end)
  returning id into v_id;
  insert into public.pan_add_log (user_id) values (v_uid);
  return v_id;
end;
$$;
revoke execute on function private.save_pan(text, text, text, boolean) from public, anon, authenticated;

-- Older app versions: same name, arguments and columns as before. Permission is not recorded (the old screen does
-- not ask for it); the new app asks before the PAN is next used for a family check.
create or replace function public.add_pan(p_label text, p_pan text)
returns table (id uuid, label text, pan_last4 text, created_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  v_id := private.save_pan(coalesce(nullif(trim(p_label), ''), 'PAN'), p_pan, null, false);
  return query select up.id, up.label, up.pan_last4, up.created_at from public.user_pans up where up.id = v_id;
end;
$$;

-- Current app: a family member with a relation, saved only with the holder's permission confirmed.
create or replace function public.add_pan(p_label text, p_pan text, p_relation text, p_holder_confirmed boolean)
returns table (id uuid, label text, relation text, pan_last4 text, holder_confirmed boolean, consent_version text, consent_at timestamptz, created_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if p_holder_confirmed is not true then
    raise exception 'CONSENT_REQUIRED' using hint = 'Confirm that this person has allowed you to use their PAN.';
  end if;
  v_id := private.save_pan(p_label, p_pan, p_relation, true);
  return query select up.id, up.label, up.relation, up.pan_last4, up.holder_confirmed, up.consent_version, up.consent_at, up.created_at
                 from public.user_pans up where up.id = v_id;
end;
$$;
revoke execute on function public.add_pan(text, text, text, boolean) from public, anon;
grant execute on function public.add_pan(text, text, text, boolean) to authenticated;

-- Record the holder's permission for PANs saved earlier. Only the caller's own PANs; returns how many were updated.
create or replace function public.confirm_pan_consent(p_pan_ids uuid[])
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := private.require_full_account();
  v_n integer;
begin
  if p_pan_ids is null or coalesce(array_length(p_pan_ids, 1), 0) = 0 or array_length(p_pan_ids, 1) > 50 then
    raise exception 'INVALID_REQUEST';
  end if;
  update public.user_pans up
     set holder_confirmed = true, consent_version = private.pan_consent_version(), consent_at = now()
   where up.user_id = v_uid and up.id = any (p_pan_ids) and not up.holder_confirmed;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke execute on function public.confirm_pan_consent(uuid[]) from public, anon;
grant execute on function public.confirm_pan_consent(uuid[]) to authenticated;

-- Reading a PAN back (for the assisted check on the registrar's own page) needs a real account too.
create or replace function public.reveal_pan(p_pan_id uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := private.require_full_account();
begin
  return (select private.decrypt_pan(up.pan_encrypted) from public.user_pans up where up.id = p_pan_id and up.user_id = v_uid);
end;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- 3. ipo_applications: 'not_applied', and a short lock while one lookup is running
-- ---------------------------------------------------------------------------------------------------------
alter table public.ipo_applications drop constraint if exists ipo_applications_status_check;
alter table public.ipo_applications add constraint ipo_applications_status_check
  check (status in ('pending','allotted','partial','not_allotted','not_applied','not_found','manual','error'));
alter table public.ipo_applications add column if not exists check_lock_until timestamptz;

-- Same rule as before (clients may only edit their own fields), now also covering the lock.
create or replace function public.protect_application_columns()
returns trigger language plpgsql as $$
begin
  if (select auth.role()) = 'authenticated' and coalesce(current_setting('app.allow_result_write', true), '') <> 'on' then
    new.status := old.status; new.shares_allotted := old.shares_allotted; new.shares_applied := old.shares_applied;
    new.amount_refunded := old.amount_refunded; new.category := old.category; new.check_count := old.check_count;
    new.last_checked_at := old.last_checked_at; new.last_error := old.last_error; new.result_raw := old.result_raw;
    new.notified_at := old.notified_at; new.user_id := old.user_id; new.ipo_id := old.ipo_id; new.pan_id := old.pan_id;
    new.check_lock_until := old.check_lock_until;
  end if;
  return new;
end $$;

-- Tracking an IPO starts automatic lookups, so it needs a real account as well. Otherwise unchanged.
create or replace function public.add_application(p_ipo_id uuid, p_pan_id uuid, p_application_no text default null, p_lots integer default null)
returns setof public.ipo_applications
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := private.require_full_account();
  v_allot date;
  v_driver text;
  v_id uuid;
begin
  if not exists (select 1 from public.user_pans up where up.id = p_pan_id and up.user_id = v_uid) then
    raise exception 'PAN_NOT_FOUND';
  end if;
  select allotment_date, registrar->>'driver' into v_allot, v_driver from public.ipos where id = p_ipo_id;
  if not found then raise exception 'IPO_NOT_FOUND'; end if;

  insert into public.ipo_applications (user_id, ipo_id, pan_id, application_no, lots_applied, registrar, next_check_at)
  values (
    v_uid, p_ipo_id, p_pan_id, nullif(trim(p_application_no), ''), p_lots, v_driver,
    -- first check at 10:00 IST on allotment day (or now, if that has passed)
    greatest(now(), coalesce(v_allot, current_date)::timestamptz + interval '4 hours 30 minutes')
  )
  on conflict (user_id, ipo_id, pan_id) do update
    set application_no = coalesce(excluded.application_no, public.ipo_applications.application_no),
        lots_applied   = coalesce(excluded.lots_applied, public.ipo_applications.lots_applied),
        status = case when public.ipo_applications.status in ('allotted','partial','not_allotted') then public.ipo_applications.status else 'pending' end,
        next_check_at = greatest(now(), public.ipo_applications.next_check_at)
  returning id into v_id;

  return query select * from public.ipo_applications a where a.id = v_id;
end;
$$;

-- The scheduled checker's list: now also re-checks "no application found" while the registrar may still be
-- loading its data, and skips an application that is being looked up right now. Same columns as before.
create or replace function public.due_applications(p_limit integer default 50)
returns table (
  application_id uuid, user_id uuid, ipo_id uuid, slug text, ipo_name text, registrar jsonb,
  allotment_date date, listing_date date, pan text, application_no text, status text, check_count integer, registrar_driver text
)
language sql stable security definer set search_path = '' as $$
  select a.id, a.user_id, a.ipo_id, i.slug, i.name, i.registrar, i.allotment_date, i.listing_date,
         private.decrypt_pan(up.pan_encrypted), a.application_no, a.status, a.check_count, i.registrar->>'driver'
  from public.ipo_applications a
  join public.ipos i on i.id = a.ipo_id
  join public.user_pans up on up.id = a.pan_id
  where a.status in ('pending','error','not_found','not_applied')
    and a.next_check_at <= now()
    and a.check_count < 60
    and (a.check_lock_until is null or a.check_lock_until < now())
    and (i.listing_date is null or i.listing_date >= current_date - 7)
  order by a.next_check_at
  limit p_limit;
$$;
revoke execute on function public.due_applications(integer) from public, anon, authenticated;
grant execute on function public.due_applications(integer) to service_role;

-- ---------------------------------------------------------------------------------------------------------
-- 4. registrar_issue_refs: the registrar's own id for an IPO
-- ---------------------------------------------------------------------------------------------------------
-- Written by the checker after one clear match between our IPO name and the registrar's list, then reused, so a
-- PAN is never sent against an issue picked by a loose name match. The app cannot read or write it.
create table if not exists public.registrar_issue_refs (
  id            uuid primary key default gen_random_uuid(),
  ipo_id        uuid not null references public.ipos (id) on delete cascade,
  driver        text not null check (driver ~ '^[a-z0-9_]{2,30}$'),
  client_id     text not null check (client_id ~ '^[A-Za-z0-9_-]{1,40}$'),
  matched_name  text not null check (char_length(matched_name) between 1 and 200),
  matched_at    timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (ipo_id, driver)
);
drop trigger if exists registrar_issue_refs_set_updated_at on public.registrar_issue_refs;
create trigger registrar_issue_refs_set_updated_at before update on public.registrar_issue_refs
  for each row execute function public.set_updated_at();
alter table public.registrar_issue_refs enable row level security;
revoke all on public.registrar_issue_refs from anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------
-- 5. registrar_state: switch, spacing and pause per registrar
-- ---------------------------------------------------------------------------------------------------------
create table if not exists public.registrar_state (
  driver           text primary key check (driver ~ '^[a-z0-9_]{2,30}$'),
  auto_enabled     boolean not null,                       -- false = always use the manual / assisted check
  min_interval_ms  integer not null default 1500 check (min_interval_ms between 200 and 60000),
  next_allowed_at  timestamptz not null default now(),     -- when the next request may start
  fail_count       integer not null default 0,             -- failures in a row
  cooldown_until   timestamptz,                            -- no requests before this (set after repeated failures)
  last_ok_at       timestamptz,
  last_fail_at     timestamptz,
  note             text check (note is null or char_length(note) <= 300),
  updated_at       timestamptz not null default now()
);
alter table public.registrar_state enable row level security;
revoke all on public.registrar_state from anon, authenticated;

-- MUFG Intime and Bigshare stay automatic, as they are today. KFintech starts switched off: it stays on the
-- assisted check until someone has verified the automatic lookup and turns it on:
--   update public.registrar_state set auto_enabled = true where driver = 'kfintech';
insert into public.registrar_state (driver, auto_enabled, note) values
  ('mufg', true, null),
  ('linkintime', true, null),
  ('bigshare', true, null),
  ('kfintech', false, 'Off until the automatic lookup has been verified with a consenting PAN.')
on conflict (driver) do nothing;

-- Take a turn at a registrar. Returns whether it is switched on, how long to wait before sending the request so
-- that requests are spaced out (also across separate runs of the function), and until when it is paused.
create or replace function public.registrar_gate(p_driver text)
returns table (auto_enabled boolean, wait_ms integer, blocked_until timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  r public.registrar_state%rowtype;
  v_start timestamptz;
begin
  select * into r from public.registrar_state s where s.driver = p_driver for update;
  if not found then
    return query select false, 0, null::timestamptz;   -- a registrar we have no row for is never automatic
    return;
  end if;
  if not r.auto_enabled then
    return query select false, 0, null::timestamptz;
    return;
  end if;
  if r.cooldown_until is not null and r.cooldown_until > now() then
    return query select true, 0, r.cooldown_until;
    return;
  end if;
  v_start := greatest(now(), r.next_allowed_at);
  update public.registrar_state s
     set next_allowed_at = v_start + make_interval(secs => r.min_interval_ms / 1000.0), updated_at = now()
   where s.driver = p_driver;
  return query select true, greatest(0, (extract(epoch from (v_start - now())) * 1000)::integer), null::timestamptz;
end;
$$;
revoke execute on function public.registrar_gate(text) from public, anon, authenticated;
grant execute on function public.registrar_gate(text) to service_role;

-- Tell the gate how a request went. Four failures in a row pause the registrar for ten minutes.
create or replace function public.registrar_report(p_driver text, p_ok boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_ok then
    update public.registrar_state s set fail_count = 0, cooldown_until = null, last_ok_at = now(), updated_at = now() where s.driver = p_driver;
  else
    update public.registrar_state s
       set fail_count = s.fail_count + 1,
           last_fail_at = now(),
           cooldown_until = case when s.fail_count + 1 >= 4 then now() + interval '10 minutes' else s.cooldown_until end,
           updated_at = now()
     where s.driver = p_driver;
  end if;
end;
$$;
revoke execute on function public.registrar_report(text, boolean) from public, anon, authenticated;
grant execute on function public.registrar_report(text, boolean) to service_role;

-- ---------------------------------------------------------------------------------------------------------
-- 6. Helpers for check-allotments (service role only)
-- ---------------------------------------------------------------------------------------------------------
-- The tracked application for one person and one IPO, created if it is not there yet. The function has already
-- checked that the PAN belongs to the user.
create or replace function public.ensure_application(p_user_id uuid, p_ipo_id uuid, p_pan_id uuid)
returns setof public.ipo_applications
language plpgsql security definer set search_path = ''
as $$
declare
  v_allot date;
  v_driver text;
begin
  if not exists (select 1 from public.user_pans up where up.id = p_pan_id and up.user_id = p_user_id) then
    raise exception 'PAN_NOT_FOUND';
  end if;
  select allotment_date, registrar->>'driver' into v_allot, v_driver from public.ipos where id = p_ipo_id;
  if not found then raise exception 'IPO_NOT_FOUND'; end if;
  insert into public.ipo_applications (user_id, ipo_id, pan_id, registrar, next_check_at)
  values (p_user_id, p_ipo_id, p_pan_id, v_driver, greatest(now(), coalesce(v_allot, current_date)::timestamptz + interval '4 hours 30 minutes'))
  on conflict (user_id, ipo_id, pan_id) do nothing;
  return query select * from public.ipo_applications a where a.user_id = p_user_id and a.ipo_id = p_ipo_id and a.pan_id = p_pan_id;
end;
$$;
revoke execute on function public.ensure_application(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.ensure_application(uuid, uuid, uuid) to service_role;

-- Mark one application as "being looked up" for a short time. False = someone else is already looking it up.
create or replace function public.claim_application_check(p_application_id uuid, p_seconds integer default 90)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  update public.ipo_applications a
     set check_lock_until = now() + make_interval(secs => least(greatest(coalesce(p_seconds, 90), 10), 300))
   where a.id = p_application_id and (a.check_lock_until is null or a.check_lock_until < now())
  returning a.id into v_id;
  return v_id is not null;
end;
$$;
revoke execute on function public.claim_application_check(uuid, integer) from public, anon, authenticated;
grant execute on function public.claim_application_check(uuid, integer) to service_role;
