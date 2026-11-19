-- =========================================================================================================
-- Fix: the IPO data sync has been failing since migration 20261117001000 (office state).
--
-- That migration added ipos.office_state, a column the database fills in by calling
-- private.state_from_address(), and then took away everyone's right to call that function. The sync writes
-- IPOs as the server role (service_role), and the database refused every write with
-- "permission denied for function state_from_address". So no IPO has been updated since.
--
-- This gives the server role the right to call the function. App users still cannot call it.
-- Nothing else is changed.
-- =========================================================================================================

grant execute on function private.state_from_address(text) to service_role;
