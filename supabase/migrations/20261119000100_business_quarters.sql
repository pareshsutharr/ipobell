-- =========================================================================================================
-- Business financial tracker: an owner enters the company's figures once a quarter (Get Listed → Financial
-- Tracker) and the app shows the trend.
--
--   public.business_quarters   one row per user per quarter. Amounts are in ₹ crore.
--                              `fy` is the calendar year in which the financial year ends (FY 2026-27 → 2027),
--                              `quarter` 1..4 is Apr–Jun, Jul–Sep, Oct–Dec, Jan–Mar.
--
-- Private to the owner: a user reads and writes only their own rows, and the admin panel has no access to
-- this table. The advisory team sees a summary only if the owner sends one by booking a call.
-- Rows go when the account is deleted (on delete cascade).
--
-- Adds a table only. No existing table, view, function or row is changed.
-- =========================================================================================================

create table if not exists public.business_quarters (
  user_id     uuid not null references auth.users (id) on delete cascade,
  fy          integer not null check (fy between 2015 and 2100),
  quarter     smallint not null check (quarter between 1 and 4),
  revenue     numeric(12, 2) not null check (revenue >= 0 and revenue <= 100000),
  pat         numeric(12, 2) not null check (pat between -100000 and 100000),
  ebitda      numeric(12, 2) check (ebitda between -100000 and 100000),
  net_worth   numeric(12, 2) check (net_worth between -100000 and 100000),
  debt        numeric(12, 2) check (debt >= 0 and debt <= 100000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, fy, quarter)
);

comment on table public.business_quarters is 'Business financial tracker: one row per user per quarter, amounts in INR crore. Private to the owner.';

drop trigger if exists business_quarters_set_updated_at on public.business_quarters;
create trigger business_quarters_set_updated_at before update on public.business_quarters
  for each row execute function public.set_updated_at();

alter table public.business_quarters enable row level security;
drop policy if exists "business quarters: own" on public.business_quarters;
create policy "business quarters: own" on public.business_quarters for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.business_quarters from anon, authenticated;
grant select, insert, update, delete on public.business_quarters to authenticated;
