-- =========================================================================================================
-- News: pictures and videos.
--
-- Adds three columns to public.news_items (created in 20261119000200):
--   image_url   the address of the picture the publisher put in its own feed. The picture is not copied; the
--               app shows it from the publisher's server.
--   kind        'article' or 'video'.
--   video_id    the YouTube id of a video, for kind = 'video'.
--
-- Videos come from the YouTube channels listed in app_settings['news'].youtube_channels, which starts empty.
-- Existing rows keep working: they become articles without a picture. Nothing else is changed.
-- =========================================================================================================

alter table public.news_items
  add column if not exists image_url text check (image_url ~ '^https://' and char_length(image_url) <= 600),
  add column if not exists kind text not null default 'article' check (kind in ('article', 'video')),
  add column if not exists video_id text check (video_id ~ '^[A-Za-z0-9_-]{11}$');

alter table public.news_items drop constraint if exists news_items_video_has_id;
alter table public.news_items add constraint news_items_video_has_id check ((kind = 'video') = (video_id is not null));

comment on column public.news_items.image_url is 'Address of the publisher''s own picture for this headline. Shown from the publisher''s server, never copied.';

-- The list of YouTube channels starts empty; the team adds channels to it.
update public.app_settings
   set value = value || '{"youtube_channels": []}'::jsonb
 where key = 'news' and not (value ? 'youtube_channels');
