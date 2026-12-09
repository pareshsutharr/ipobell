-- Industry benchmarks for the business dashboard (2 Dec 2026).
-- The team enters, for an industry's measure, the typical range and where it comes from; the app shows the owner
-- how their own figure compares. Published rows are public; drafts are visible to admins only. No owner data here.

create table if not exists public.kpi_benchmarks (
  industry    text not null check (industry in ('healthcare','hotels','manufacturing','retail','it')),
  kpi         text not null check (kpi ~ '^[a-zA-Z]{2,40}$'),
  low         numeric not null,
  high        numeric not null,
  source_name text not null check (char_length(source_name) between 3 and 140),
  source_url  text check (source_url is null or (source_url ~ '^https://' and char_length(source_url) <= 500)),
  period      text check (period is null or char_length(period) <= 60),
  published   boolean not null default false,
  updated_by  uuid references auth.users (id) on delete set null,
  updated_at  timestamptz not null default now(),
  primary key (industry, kpi),
  check (low <= high)
);

create or replace function public.kpi_benchmarks_stamp()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  if (select auth.uid()) is not null then new.updated_by := (select auth.uid()); end if;
  return new;
end;
$$;
revoke execute on function public.kpi_benchmarks_stamp() from public, anon, authenticated;
drop trigger if exists kpi_benchmarks_stamp on public.kpi_benchmarks;
create trigger kpi_benchmarks_stamp before insert or update on public.kpi_benchmarks
  for each row execute function public.kpi_benchmarks_stamp();

alter table public.kpi_benchmarks enable row level security;
drop policy if exists "kpi_benchmarks: published are public" on public.kpi_benchmarks;
drop policy if exists "kpi_benchmarks: admins read all" on public.kpi_benchmarks;
drop policy if exists "kpi_benchmarks: admins insert" on public.kpi_benchmarks;
drop policy if exists "kpi_benchmarks: admins update" on public.kpi_benchmarks;
drop policy if exists "kpi_benchmarks: admins delete" on public.kpi_benchmarks;
create policy "kpi_benchmarks: published are public" on public.kpi_benchmarks for select to anon, authenticated using (published);
create policy "kpi_benchmarks: admins read all" on public.kpi_benchmarks for select to authenticated using (public.is_admin());
create policy "kpi_benchmarks: admins insert" on public.kpi_benchmarks for insert to authenticated with check (public.is_admin());
create policy "kpi_benchmarks: admins update" on public.kpi_benchmarks for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "kpi_benchmarks: admins delete" on public.kpi_benchmarks for delete to authenticated using (public.is_admin());
revoke all on public.kpi_benchmarks from anon, authenticated;
grant select on public.kpi_benchmarks to anon, authenticated;
grant insert, update, delete on public.kpi_benchmarks to authenticated;   -- narrowed to admins by the policies above
