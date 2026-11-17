-- KFintech by stored issue id (17 Nov 2026).
--
-- KFintech's lookup answers plain requests from this app when it is given the issue id; only its list of issues
-- is limited to browsers. So the id of an IPO is now entered by the team and the list is never fetched.
--
--   1. public.registrar_issue_refs  admins can read and edit it (until now only the checker could)
--   2. Jio Platforms                its KFintech issue id, given by the owner
--   3. public.registrar_state       KFintech switched on. An IPO without a stored id still uses the registrar's page.
-- To switch off:  update public.registrar_state set auto_enabled = false where driver = 'kfintech';

drop policy if exists "registrar_issue_refs: admins read" on public.registrar_issue_refs;
drop policy if exists "registrar_issue_refs: admins insert" on public.registrar_issue_refs;
drop policy if exists "registrar_issue_refs: admins update" on public.registrar_issue_refs;
drop policy if exists "registrar_issue_refs: admins delete" on public.registrar_issue_refs;
create policy "registrar_issue_refs: admins read" on public.registrar_issue_refs for select to authenticated using (public.is_admin());
create policy "registrar_issue_refs: admins insert" on public.registrar_issue_refs for insert to authenticated with check (public.is_admin());
create policy "registrar_issue_refs: admins update" on public.registrar_issue_refs for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "registrar_issue_refs: admins delete" on public.registrar_issue_refs for delete to authenticated using (public.is_admin());
grant select, insert, update, delete on public.registrar_issue_refs to authenticated;   -- admins only, by policy

insert into public.registrar_issue_refs (ipo_id, driver, client_id, matched_name)
select i.id, 'kfintech', '78061126051', i.name
  from public.ipos i
 where i.name = 'Jio Platforms' and lower(i.registrar->>'driver') = 'kfintech'
on conflict (ipo_id, driver) do update set client_id = excluded.client_id, matched_name = excluded.matched_name, matched_at = now();

update public.registrar_state
   set auto_enabled = true,
       note = 'On since 17 Nov 2026: lookup by the issue id stored for the IPO. IPOs without a stored id use the registrar''s page.',
       fail_count = 0,
       cooldown_until = null,
       updated_at = now()
 where driver = 'kfintech';
