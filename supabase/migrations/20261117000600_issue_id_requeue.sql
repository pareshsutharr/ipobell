-- When a registrar issue id is stored for an IPO, check again for everyone already tracking it (17 Nov 2026).
--
-- A KFintech IPO without a stored id is marked "check on the registrar's page" by the scheduled run, and such
-- applications are not looked at again. Once the id is stored (by an admin, or by the list importer), those
-- applications go back in the queue, so the scheduled run fetches the result and sends the usual push.
-- Results already known (allotted, partly allotted, not allotted) are never touched.

create or replace function public.registrar_issue_refs_requeue()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.client_id is distinct from old.client_id then
    update public.ipo_applications a
       set status = 'pending', next_check_at = now(), check_lock_until = null, last_error = null
     where a.ipo_id = new.ipo_id
       and a.status in ('manual', 'error', 'not_found', 'not_applied')
       and exists (select 1 from public.ipos i where i.id = a.ipo_id and lower(i.registrar->>'driver') = new.driver);
  end if;
  return new;
end;
$$;
revoke execute on function public.registrar_issue_refs_requeue() from public, anon, authenticated;
drop trigger if exists registrar_issue_refs_requeue on public.registrar_issue_refs;
create trigger registrar_issue_refs_requeue after insert or update on public.registrar_issue_refs
  for each row execute function public.registrar_issue_refs_requeue();
