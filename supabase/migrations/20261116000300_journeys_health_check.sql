-- Tool journeys: file balance sheet check leads under their own tool (16 Nov 2026).
--
-- public.analytics_tool_journeys() matched a lead to a tool by its source. The source 'balance-sheet-check'
-- (added in 20261116000100) was not in the list, so those leads were counted under "Book a call" and a finished
-- balance sheet check never showed as "submitted". The valuation range and compare tools send their leads with
-- the shared source 'business-hub'; they are told apart by the "Tool" name the app puts in the lead's payload, so
-- their rows get the lead's phone number too. Only the lead-to-tool list changes; the rest of the function is the
-- same as in 20261029000600.

create or replace function public.analytics_tool_journeys(
  p_from timestamptz, p_to timestamptz,
  p_tool text default null, p_stage text default null, p_audience text default null, p_limit integer default 500)
returns table (
  user_id uuid, display_name text, email text, phone text, company_name text, audience text, is_anonymous boolean,
  tool text, first_started timestamptz, last_activity timestamptz, starts bigint,
  completed boolean, completed_at timestamptz, result jsonb,
  lead_submitted boolean, lead_at timestamptz, lead_id uuid, stage text,
  last_screen text, platform text, app_version text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return query
  with user_aud as (
    select u.user_id, coalesce(p.role, u.ev_role, 'unknown') as audience
      from (select e.user_id, mode() within group (order by e.role) filter (where e.role is not null) as ev_role
              from public.analytics_events e where e.created_at >= p_from and e.created_at < p_to group by e.user_id) u
      left join public.profiles p on p.id = u.user_id),
  ev as (
    select e.*, coalesce(ua.audience, 'unknown') as audience
      from public.analytics_events e left join user_aud ua on ua.user_id = e.user_id
     where e.created_at >= p_from and e.created_at < p_to
       and e.event in ('tool_start', 'tool_complete', 'lead_submit', 'screen_view')
       and (p_audience is null or p_audience = '' or coalesce(ua.audience, 'unknown') = p_audience)),
  per as (
    select ev.user_id, ev.props ->> 'tool' as tool,
           max(ev.audience) as audience,
           min(ev.created_at) filter (where ev.event = 'tool_start') as first_started,
           max(ev.created_at) as last_activity,
           count(*) filter (where ev.event = 'tool_start') as starts,
           bool_or(ev.event = 'tool_complete') as completed,
           max(ev.created_at) filter (where ev.event = 'tool_complete') as completed_at,
           (array_agg(ev.props order by ev.created_at desc) filter (where ev.event = 'tool_complete'))[1] as result,
           bool_or(ev.event = 'lead_submit') as lead_event,
           max(ev.created_at) filter (where ev.event = 'lead_submit') as lead_event_at,
           max(ev.platform) as platform, max(ev.app_version) as app_version
      from ev where ev.props ? 'tool' and ev.event in ('tool_start','tool_complete','lead_submit')
     group by ev.user_id, ev.props ->> 'tool'),
  leads as (
    select bl.user_id,
           case when bl.source = 'business-hub' and bl.payload ->> 'Tool' = 'Valuation range' then 'valuation'
                when bl.source = 'business-hub' and bl.payload ->> 'Tool' = 'Compare my company' then 'peers'
                else case bl.source when 'readiness-tool' then 'readiness' when 'eligibility-check' then 'eligibility'
                          when 'issue-size-calculator' then 'issue_size' when 'issue-cost-estimator' then 'issue_cost'
                          when 'sme-ipo-checklist' then 'checklist' when 'balance-sheet-check' then 'health_check'
                          else 'book_call' end end as tool,
           max(bl.created_at) as lead_at, (array_agg(bl.id order by bl.created_at desc))[1] as lead_id,
           max(bl.phone) as phone, max(bl.company_name) as company_name, max(bl.email) as email
      from public.business_leads bl
     where bl.user_id is not null and bl.created_at >= p_from and bl.created_at < p_to + interval '1 day'
     group by bl.user_id, 2),
  last_scr as (
    select ev.user_id, (array_agg(coalesce(ev.screen, ev.props ->> 'path') order by ev.created_at desc))[1] as last_screen
      from ev where ev.event = 'screen_view' group by ev.user_id)
  select per.user_id, p.display_name, coalesce(p.email, l.email) as email, coalesce(p.phone, l.phone) as phone,
         coalesce(p.company_name, l.company_name) as company_name, per.audience, coalesce(p.is_anonymous, true) as is_anonymous,
         per.tool, per.first_started, per.last_activity, per.starts,
         per.completed, per.completed_at, coalesce(per.result, '{}'::jsonb) as result,
         (per.lead_event or l.lead_id is not null) as lead_submitted, coalesce(l.lead_at, per.lead_event_at) as lead_at, l.lead_id,
         case when (per.lead_event or l.lead_id is not null) then 'submitted' when per.completed then 'completed' else 'started' end as stage,
         ls.last_screen, per.platform, per.app_version
    from per
    left join public.profiles p on p.id = per.user_id
    left join leads l on l.user_id = per.user_id and l.tool = per.tool
    left join last_scr ls on ls.user_id = per.user_id
   where (p_tool is null or p_tool = '' or per.tool = p_tool)
     and (p_stage is null or p_stage = ''
          or (p_stage = 'started'   and not per.completed and not (per.lead_event or l.lead_id is not null))
          or (p_stage = 'completed' and per.completed and not (per.lead_event or l.lead_id is not null))
          or (p_stage = 'submitted' and (per.lead_event or l.lead_id is not null))
          or (p_stage = 'not_submitted' and not (per.lead_event or l.lead_id is not null)))
   order by per.last_activity desc
   limit least(coalesce(p_limit, 500), 2000);
end;
$$;
grant execute on function public.analytics_tool_journeys(timestamptz, timestamptz, text, text, text, integer) to authenticated;
