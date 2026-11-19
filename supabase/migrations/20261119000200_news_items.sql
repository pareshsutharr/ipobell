-- =========================================================================================================
-- News screen: IPO headlines read from Google News by the sync-news function.
--
--   public.news_items   one row per headline per topic: title, publisher, link, time. No article text.
--                       topic is 'ipo' (general), 'sme', or a sector key (see functions/_shared/news.ts).
--
-- Everyone can read headlines that are not hidden. Only the server writes them. An admin can hide a headline
-- (hidden = true) so it no longer shows in the app; a hidden row stays until it ages out, so the next run does
-- not bring it back. Headlines older than 21 days are deleted by the function on each run.
--
-- Adds a table, one settings row and one scheduled job. No existing table, view, function or row is changed.
-- =========================================================================================================

create table if not exists public.news_items (
  id            bigint generated always as identity primary key,
  guid          text not null check (char_length(guid) between 1 and 600),
  topic         text not null check (topic ~ '^[a-z]{2,20}$'),
  title         text not null check (char_length(title) between 12 and 300),
  source        text not null check (char_length(source) between 1 and 80),
  source_url    text check (source_url ~ '^https://' and char_length(source_url) <= 300),
  url           text not null check (url ~ '^https://' and char_length(url) <= 1500),
  published_at  timestamptz not null,
  hidden        boolean not null default false,
  created_at    timestamptz not null default now(),
  unique (guid, topic)
);

comment on table public.news_items is 'IPO headlines for the app News screen: title, publisher, link and time only. Written by the sync-news function.';

create index if not exists news_items_topic_time on public.news_items (topic, published_at desc) where not hidden;

alter table public.news_items enable row level security;
drop policy if exists "news: read visible" on public.news_items;
drop policy if exists "news: admins read" on public.news_items;
drop policy if exists "news: admins hide" on public.news_items;
create policy "news: read visible" on public.news_items for select to anon, authenticated using (not hidden);
create policy "news: admins read" on public.news_items for select to authenticated using (public.is_admin());
create policy "news: admins hide" on public.news_items for update to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.news_items from anon, authenticated;
grant select on public.news_items to anon, authenticated;
-- An admin may change only the hidden flag: the headline, publisher and link stay as the publisher gave them.
grant update (hidden) on public.news_items to authenticated;

insert into public.app_settings (key, value, description)
values ('news', '{"enabled": true}'::jsonb, 'News screen: set enabled to false to stop reading new headlines.')
on conflict (key) do nothing;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'ipobell-sync-news') then
    perform cron.unschedule('ipobell-sync-news');
  end if;
end $$;

-- Every 3 hours at :35 (UTC).
select cron.schedule(
  'ipobell-sync-news',
  '35 */3 * * *',
  $$ select private.invoke_edge_function('sync-news', '{}'::jsonb); $$
);
