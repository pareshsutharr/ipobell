-- =========================================================================================================
-- News: the publisher's own short summary of a headline, so the app can show a story page before the reader
-- opens the publisher's site.
--
-- Adds one column to public.news_items. It holds the summary the publisher wrote for its own feed (at most
-- 500 characters), never the article. Existing rows keep working without one. Nothing else is changed.
-- =========================================================================================================

alter table public.news_items
  add column if not exists summary text check (char_length(summary) between 40 and 520);

comment on column public.news_items.summary is 'The short summary the publisher wrote for its own feed. Never the article text.';
