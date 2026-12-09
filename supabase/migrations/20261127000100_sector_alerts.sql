-- Peers from classified sectors, and a daily "an IPO in your sector" alert (27 Nov 2026).
--
-- sector_peers used only sectors entered by the team. It now falls back to the sector chosen from the company
-- description (public.ipo_feed_sector), the same rule public.ipo_directory already uses. A team entry still wins.

create or replace function public.sector_peers(p_sector text)
returns table (
  slug text, name text, board text, status text, listing_date date, issue_size_cr numeric,
  pe numeric, pat_margin numeric, roce numeric, ronw numeric, debt_equity numeric,
  period text, revenue numeric, profit numeric, net_worth numeric, total_borrowing numeric
)
language sql stable security definer set search_path = ''
as $$
  select i.slug, coalesce(i.display_name, i.name), i.board, i.status, i.listing_date, i.issue_size_cr,
         private.kpi_number(i.kpis, 'pe'), private.kpi_number(i.kpis, 'pat_margin'), private.kpi_number(i.kpis, 'roce'),
         private.kpi_number(i.kpis, 'ronw'), private.kpi_number(i.kpis, 'debt_equity'),
         f.period, coalesce(f.revenue, f.total_income), f.profit, f.net_worth, f.total_borrowing
    from public.ipos i
    left join public.ipo_admin_data d on d.ipo_id = i.id
    left join public.ipo_feed_sector s on s.ipo_id = i.id
    left join lateral (
      -- latest full financial year (period ending 31 March); a newer part-year is skipped
      select x.period, x.revenue, x.total_income, x.profit, x.net_worth, x.total_borrowing
        from public.ipo_financials x
       where x.ipo_id = i.id and x.period ~* '(^|[^0-9])31\s*(st)?\s*mar|mar(ch)?\.?\s*31'
       order by x.period_order asc
       limit 1
    ) f on true
   where coalesce(d.sector, s.sector) = p_sector
   order by i.listing_date desc nulls last, i.slug
   limit 200;
$$;
revoke execute on function public.sector_peers(text) from public;
grant execute on function public.sector_peers(text) to anon, authenticated;

-- Every day at 10:15 IST (04:45 UTC): classify new IPOs, then tell business owners in the same sector.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'ipobell-sector-alerts') then
    perform cron.unschedule('ipobell-sector-alerts');
  end if;
end $$;
select cron.schedule('ipobell-sector-alerts', '45 4 * * *', $$ select private.invoke_edge_function('sector-alerts', '{}'::jsonb); $$);
