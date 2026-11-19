-- =========================================================================================================
-- My news: a person chooses the news topics they want (All IPO news, SME, sectors, videos) and whether to be
-- told when new stories arrive on those topics.
--
--   public.news_preferences   one row per user: the chosen topics and the notify switch.
--                             last_notified_at is written by the server only, to space the alerts out.
--
-- A user reads and writes only their own row, and can change only the topics and the switch. The row goes
-- when the account is deleted. Adds a table only; nothing existing is changed.
-- =========================================================================================================

create table if not exists public.news_preferences (
  user_id           uuid primary key references auth.users (id) on delete cascade,
  topics            text[] not null default '{}'
                    check (cardinality(topics) <= 14
                           and topics <@ array['ipo','sme','manufacturing','infrastructure','pharma','financial','it','retail','textile','chemicals','agro','energy','fmcg','videos']::text[]),
  notify            boolean not null default false,
  last_notified_at  timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

comment on table public.news_preferences is 'My news: the topics a user follows in the News tab and whether they get news alerts. Private to the user.';

drop trigger if exists news_preferences_set_updated_at on public.news_preferences;
create trigger news_preferences_set_updated_at before update on public.news_preferences
  for each row execute function public.set_updated_at();

create index if not exists news_preferences_notify_idx on public.news_preferences (user_id) where notify;

alter table public.news_preferences enable row level security;
drop policy if exists "news preferences: own" on public.news_preferences;
create policy "news preferences: own" on public.news_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.news_preferences from anon, authenticated;
grant select, delete on public.news_preferences to authenticated;
-- Only the topics and the switch can be written by the user; last_notified_at belongs to the server.
grant insert (user_id, topics, notify) on public.news_preferences to authenticated;
grant update (topics, notify) on public.news_preferences to authenticated;
