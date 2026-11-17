-- State of each IPO from the data feed (17 Nov 2026).
--
-- The feed has no "state" field, but it gives the company's registered office address (ipos.company_contact.address)
-- for most IPOs, and that address names the state and carries a PIN code. public.ipos.office_state is read from it:
--   1. the state or union territory named last in the address (the state is written near the end; a street such as
--      "Delhi Road" earlier in the address does not win);
--   2. if no state is named, the PIN code, for PIN ranges that belong to one state only;
--   3. otherwise NULL. Nothing is guessed from the company name or the city alone.
-- A state entered by the team (public.ipo_admin_data.state) always wins. public.ipo_directory.state is
-- coalesce(team, address) and state_source says which one it is. No address or no state in it = "Not specified".
--
-- office_state is a stored generated column: it fills itself for every existing row and follows the address when the
-- sync changes it, without a trigger and without touching updated_at. To change the rules later: drop the view's
-- use of the column, drop the column, change the function, add the column again.

create or replace function private.state_from_address(p_address text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  a text := lower(regexp_replace(coalesce(p_address, ''), '\s+', ' ', 'g'));
  names constant text[] := array[
    'Andaman and Nicobar Islands', 'andaman',
    'Andhra Pradesh', 'andhra pradesh',
    'Arunachal Pradesh', 'arunachal',
    'Assam', 'assam',
    'Bihar', 'bihar',
    'Chandigarh', 'chandigarh',
    'Chhattisgarh', 'chhattisgarh|chattisgarh|chhatisgarh',
    'Dadra and Nagar Haveli and Daman and Diu', 'dadra|daman|silvassa',
    'Delhi', 'delhi',
    'Goa', 'goa',
    'Gujarat', 'gujarat|gujrat',
    'Haryana', 'haryana',
    'Himachal Pradesh', 'himachal',
    'Jammu and Kashmir', 'jammu|kashmir',
    'Jharkhand', 'jharkhand',
    'Karnataka', 'karnataka',
    'Kerala', 'kerala',
    'Ladakh', 'ladakh',
    'Lakshadweep', 'lakshadweep',
    'Madhya Pradesh', 'madhya pradesh',
    'Maharashtra', 'maharashtra|maharastra',
    'Manipur', 'manipur',
    'Meghalaya', 'meghalaya',
    'Mizoram', 'mizoram',
    'Nagaland', 'nagaland',
    'Odisha', 'odisha|orissa',
    'Puducherry', 'puducherry|pondicherry',
    'Punjab', 'punjab',
    'Rajasthan', 'rajasthan',
    'Sikkim', 'sikkim',
    'Tamil Nadu', 'tamil ?nadu',
    'Telangana', 'telangana|telengana',
    'Tripura', 'tripura',
    'Uttar Pradesh', 'uttar pradesh',
    'Uttarakhand', 'uttarakhand|uttaranchal',
    'West Bengal', 'west bengal'
  ];
  best text := null;
  best_left int := null;
  left_after int;
  i int;
  pin text;
  p3 int;
  p2 int;
begin
  if a = '' then return null; end if;

  -- 1. the state named last: the greedy ".*" stops at the last match, so the shortest remainder is the last name
  for i in 1 .. array_length(names, 1) by 2 loop
    if a ~ ('\m(' || names[i + 1] || ')\M') then
      left_after := length(regexp_replace(a, '^.*\m(' || names[i + 1] || ')\M', ''));
      if best_left is null or left_after < best_left then
        best_left := left_after;
        best := names[i];
      end if;
    end if;
  end loop;
  if best is not null then return best; end if;

  -- 2. the last six-digit PIN code (written 400053, 400 053 or 400-053)
  pin := substring(a from '^.*(?<!\d)([1-8]\d{2})[ -]?\d{3}(?!\d)');
  if pin is null then return null; end if;
  p3 := pin::int;
  p2 := p3 / 10;
  return case
    when p2 = 11 then 'Delhi'
    when p2 in (12, 13) then 'Haryana'
    when p2 in (14, 15) then 'Punjab'
    when p2 = 17 then 'Himachal Pradesh'
    when p3 = 194 then 'Ladakh'
    when p2 in (18, 19) then 'Jammu and Kashmir'
    when p3 in (246, 248, 249, 262, 263) then 'Uttarakhand'
    when p3 in (244, 247) then null                      -- shared by Uttar Pradesh and Uttarakhand
    when p2 between 20 and 28 then 'Uttar Pradesh'
    when p2 between 30 and 34 then 'Rajasthan'
    when p3 in (362, 396) then null                      -- shared by Gujarat and Daman and Diu / Dadra and Nagar Haveli
    when p2 between 36 and 39 then 'Gujarat'
    when p3 = 403 then 'Goa'
    when p2 between 40 and 44 then 'Maharashtra'
    when p2 between 45 and 48 then 'Madhya Pradesh'
    when p2 = 49 then 'Chhattisgarh'
    when p2 = 50 then 'Telangana'
    when p2 between 51 and 53 then 'Andhra Pradesh'
    when p2 between 56 and 59 then 'Karnataka'
    when p3 in (605, 607, 609) then null                 -- shared by Tamil Nadu and Puducherry
    when p2 between 60 and 64 then 'Tamil Nadu'
    when p3 in (673, 682) then null                      -- shared by Kerala with Mahe / Lakshadweep
    when p2 between 67 and 69 then 'Kerala'
    when p3 = 737 then 'Sikkim'
    when p3 = 744 then 'Andaman and Nicobar Islands'
    when p2 between 70 and 74 then 'West Bengal'
    when p2 between 75 and 77 then 'Odisha'
    when p2 = 78 then 'Assam'
    when p3 between 790 and 792 then 'Arunachal Pradesh'
    when p3 in (793, 794) then 'Meghalaya'
    when p3 = 795 then 'Manipur'
    when p3 = 796 then 'Mizoram'
    when p3 in (797, 798) then 'Nagaland'
    when p3 = 799 then 'Tripura'
    when p3 between 814 and 816 or p3 = 822 or p3 between 825 and 835 then 'Jharkhand'
    when p2 between 80 and 85 then 'Bihar'
    else null                                            -- 16x (Chandigarh / Punjab), 29x, 35x, 54x, 55x, 65x, 66x, 86x-89x: not used or shared
  end;
end;
$$;
comment on function private.state_from_address(text) is 'The state or union territory in a postal address: the one named last, else by PIN code where the PIN range belongs to one state. NULL when unclear.';
revoke execute on function private.state_from_address(text) from public, anon, authenticated;

alter table public.ipos
  add column if not exists office_state text generated always as (private.state_from_address(company_contact ->> 'address')) stored;
comment on column public.ipos.office_state is 'State of the registered office, read from the address in the data feed (private.state_from_address). NULL = no address, or no clear state in it.';

-- Same columns as before, in the same order; state now falls back to the address, and state_source is added at the end.
create or replace view public.ipo_directory
with (security_invoker = true)
as
select
  i.id, i.slug, i.name, i.display_name, i.board, i.sub_type, i.status, i.dates_tba, i.is_listed, i.logo_url,
  i.open_date, i.close_date, i.allotment_date, i.listing_date,
  i.price_band, i.price_min, i.price_max, i.issue_price, i.issue_size_cr, i.lot_size, i.min_investment,
  i.gmp, i.gmp_percent, i.gmp_expected_price, i.gmp_updated_at,
  i.sub_total, i.sub_retail, i.sub_nii, i.sub_qib, i.sub_updated_at,
  i.listing_price, i.listing_gain_percent, i.cmp, i.current_gain_percent, i.registrar,
  coalesce(d.state, i.office_state) as state, d.sector, d.industry, d.listing_platform,
  case when d.state is not null then 'team' when i.office_state is not null then 'address' end as state_source
from public.ipos i
left join public.ipo_admin_data d on d.ipo_id = i.id;

comment on view public.ipo_directory is 'IPO list columns plus state (entered by the team, else read from the registered office address; state_source says which), and team-entered sector / industry / listing platform. NULL = not known.';
grant select on public.ipo_directory to anon, authenticated;
