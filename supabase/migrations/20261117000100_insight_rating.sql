-- Star rating on a business insight (17 Nov 2026).
--
-- The team can give an IPO a rating from 1 to 5 stars as part of its insight. It is an editorial opinion, entered by
-- hand, and follows the insight's rules: it is visible only once the insight is published, and only a super admin
-- publishes (see 20261114001600). No rating is calculated by the system. Empty = no rating shown.
--
--   public.ipo_insights.rating        1 to 5, or null
--   public.ipo_insight_markers        now also carries rating and show_to_investors, so list rows can show the
--                                     stars without loading every insight (new columns are added at the end)

alter table public.ipo_insights add column if not exists rating smallint;
alter table public.ipo_insights drop constraint if exists ipo_insights_rating_check;
alter table public.ipo_insights add constraint ipo_insights_rating_check check (rating is null or rating between 1 and 5);
comment on column public.ipo_insights.rating is 'Editorial star rating, 1 to 5, entered by the team. Null = not rated.';

create or replace view public.ipo_insight_markers
with (security_invoker = true) as
  select i.ipo_id, i.verdict, i.headline, i.hero_image_url, i.published_at, i.rating, i.show_to_investors
    from public.ipo_insights i
   where i.status = 'published';
grant select on public.ipo_insight_markers to anon, authenticated;
