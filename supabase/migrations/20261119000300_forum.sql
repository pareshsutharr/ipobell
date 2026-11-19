-- =========================================================================================================
-- Discussion forum: topics that are not tied to one IPO, with replies. Same rules as IPO comments
-- (migration 20261117000900): a full account is needed to write, no links or phone numbers, rate limits,
-- a post reported by three different people is hidden until the team looks at it, and the text of a post can
-- never be edited by anyone.
--
--   public.forum_topics    one row per topic: category, title, body, the author's name and picture as they
--                          were when it was written.
--   public.forum_replies   one row per reply to a topic.
--   public.forum_reports   one row per person per reported post.
--
-- The app reads and writes only through the functions below, so it never receives another person's account id.
-- Admins read, hide, put back and delete through the tables (policies below).
-- Posts go when the author's account is deleted (on delete cascade).
--
-- Adds tables and functions only. No existing table, view, function or row is changed.
-- =========================================================================================================

create table if not exists public.forum_topics (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  category          text not null check (category in ('general','basics','sme','allotment','listing','business')),
  title             text not null check (char_length(title) between 8 and 120),
  body              text not null check (char_length(body) between 2 and 1500),
  author_name       text not null check (char_length(author_name) between 1 and 40),
  author_avatar     text check (author_avatar is null or char_length(author_avatar) <= 600),
  status            text not null default 'visible' check (status in ('visible','hidden')),
  hidden_reason     text check (hidden_reason is null or hidden_reason in ('reports','admin')),
  last_activity_at  timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists forum_topics_activity_idx on public.forum_topics (last_activity_at desc) where status = 'visible';
create index if not exists forum_topics_category_idx on public.forum_topics (category, last_activity_at desc) where status = 'visible';
create index if not exists forum_topics_user_idx on public.forum_topics (user_id, created_at desc);
drop trigger if exists forum_topics_set_updated_at on public.forum_topics;
create trigger forum_topics_set_updated_at before update on public.forum_topics
  for each row execute function public.set_updated_at();

create table if not exists public.forum_replies (
  id             uuid primary key default gen_random_uuid(),
  topic_id       uuid not null references public.forum_topics (id) on delete cascade,
  user_id        uuid not null references auth.users (id) on delete cascade,
  body           text not null check (char_length(body) between 2 and 800),
  author_name    text not null check (char_length(author_name) between 1 and 40),
  author_avatar  text check (author_avatar is null or char_length(author_avatar) <= 600),
  status         text not null default 'visible' check (status in ('visible','hidden')),
  hidden_reason  text check (hidden_reason is null or hidden_reason in ('reports','admin')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists forum_replies_topic_idx on public.forum_replies (topic_id, created_at) where status = 'visible';
create index if not exists forum_replies_user_idx on public.forum_replies (user_id, created_at desc);
drop trigger if exists forum_replies_set_updated_at on public.forum_replies;
create trigger forum_replies_set_updated_at before update on public.forum_replies
  for each row execute function public.set_updated_at();

create table if not exists public.forum_reports (
  post_kind   text not null check (post_kind in ('topic','reply')),
  post_id     uuid not null,
  user_id     uuid not null references auth.users (id) on delete cascade,
  reason      text not null check (reason in ('spam','abuse','tips','false','other')),
  created_at  timestamptz not null default now(),
  primary key (post_kind, post_id, user_id)
);

-- Reports of a post go when the post goes, however it was removed (by its author, by an admin, with its topic
-- or with the author's account).
create or replace function private.forum_drop_reports() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.forum_reports fr where fr.post_kind = tg_argv[0] and fr.post_id = old.id;
  return old;
end;
$$;
revoke execute on function private.forum_drop_reports() from public, anon, authenticated;
drop trigger if exists forum_topics_drop_reports on public.forum_topics;
create trigger forum_topics_drop_reports after delete on public.forum_topics
  for each row execute function private.forum_drop_reports('topic');
drop trigger if exists forum_replies_drop_reports on public.forum_replies;
create trigger forum_replies_drop_reports after delete on public.forum_replies
  for each row execute function private.forum_drop_reports('reply');

alter table public.forum_topics enable row level security;
alter table public.forum_replies enable row level security;
alter table public.forum_reports enable row level security;

drop policy if exists "forum_topics: admins read" on public.forum_topics;
drop policy if exists "forum_topics: admins update" on public.forum_topics;
drop policy if exists "forum_topics: admins delete" on public.forum_topics;
drop policy if exists "forum_replies: admins read" on public.forum_replies;
drop policy if exists "forum_replies: admins update" on public.forum_replies;
drop policy if exists "forum_replies: admins delete" on public.forum_replies;
drop policy if exists "forum_reports: admins read" on public.forum_reports;
create policy "forum_topics: admins read" on public.forum_topics for select to authenticated using (public.is_admin());
create policy "forum_topics: admins update" on public.forum_topics for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "forum_topics: admins delete" on public.forum_topics for delete to authenticated using (public.is_admin());
create policy "forum_replies: admins read" on public.forum_replies for select to authenticated using (public.is_admin());
create policy "forum_replies: admins update" on public.forum_replies for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "forum_replies: admins delete" on public.forum_replies for delete to authenticated using (public.is_admin());
create policy "forum_reports: admins read" on public.forum_reports for select to authenticated using (public.is_admin());

revoke all on public.forum_topics, public.forum_replies, public.forum_reports from anon, authenticated;
grant select, delete on public.forum_topics, public.forum_replies to authenticated;             -- admins only, by policy
grant update (status, hidden_reason) on public.forum_topics, public.forum_replies to authenticated;  -- admins only, by policy
grant select on public.forum_reports to authenticated;                                          -- admins only, by policy

-- ---------------------------------------------------------------------------------------------------------
-- Text rules shared by topics and replies: tidy the spacing, then refuse links and phone numbers.
-- ---------------------------------------------------------------------------------------------------------
create or replace function private.forum_clean_text(p_text text) returns text
language sql immutable set search_path = '' as $$
  select trim(regexp_replace(regexp_replace(coalesce(p_text, ''), '[ \t]+', ' ', 'g'), '(\s*\n\s*){3,}', E'\n\n', 'g'));
$$;

create or replace function private.forum_refuse_links(p_text text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_text ~* '(https?://|www\.|\mt\.me/|\mwa\.me/|\.(com|in|net|org|io|co)(\M|/))' or p_text ~ '(^|[^0-9])[6-9][0-9]{4}[ -]?[0-9]{5}([^0-9]|$)' then
    raise exception 'COMMENT_HAS_LINK' using hint = 'Links and phone numbers are not allowed.';
  end if;
end;
$$;
revoke execute on function private.forum_clean_text(text), private.forum_refuse_links(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------------------------------------
create or replace function public.list_forum_topics(p_category text default null, p_before timestamptz default null, p_limit integer default 20)
returns table (id uuid, category text, title text, body text, author_name text, author_avatar text, created_at timestamptz, last_activity_at timestamptz, replies integer, mine boolean, hidden boolean)
language sql stable security definer set search_path = ''
as $$
  select t.id, t.category, t.title, t.body, t.author_name, t.author_avatar, t.created_at, t.last_activity_at,
         (select count(*)::integer from public.forum_replies r where r.topic_id = t.id and r.status = 'visible') as replies,
         t.user_id = (select auth.uid()) as mine,
         t.status = 'hidden' as hidden
    from public.forum_topics t
   where (p_category is null or t.category = p_category)
     and (t.status = 'visible' or t.user_id = (select auth.uid()))
     and (p_before is null or t.last_activity_at < p_before)
   order by t.last_activity_at desc
   limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;
revoke execute on function public.list_forum_topics(text, timestamptz, integer) from public, anon;
grant execute on function public.list_forum_topics(text, timestamptz, integer) to authenticated;

create or replace function public.get_forum_topic(p_topic_id uuid)
returns table (id uuid, category text, title text, body text, author_name text, author_avatar text, created_at timestamptz, last_activity_at timestamptz, replies integer, mine boolean, hidden boolean)
language sql stable security definer set search_path = ''
as $$
  select t.id, t.category, t.title, t.body, t.author_name, t.author_avatar, t.created_at, t.last_activity_at,
         (select count(*)::integer from public.forum_replies r where r.topic_id = t.id and r.status = 'visible') as replies,
         t.user_id = (select auth.uid()) as mine,
         t.status = 'hidden' as hidden
    from public.forum_topics t
   where t.id = p_topic_id
     and (t.status = 'visible' or t.user_id = (select auth.uid()));
$$;
revoke execute on function public.get_forum_topic(uuid) from public, anon;
grant execute on function public.get_forum_topic(uuid) to authenticated;

-- Replies read oldest first, like a conversation. A reply to a hidden topic is shown only to the topic's author.
create or replace function public.list_forum_replies(p_topic_id uuid, p_after timestamptz default null, p_limit integer default 50)
returns table (id uuid, body text, author_name text, author_avatar text, created_at timestamptz, mine boolean, hidden boolean)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.body, r.author_name, r.author_avatar, r.created_at,
         r.user_id = (select auth.uid()) as mine,
         r.status = 'hidden' as hidden
    from public.forum_replies r
    join public.forum_topics t on t.id = r.topic_id
   where r.topic_id = p_topic_id
     and (t.status = 'visible' or t.user_id = (select auth.uid()))
     and (r.status = 'visible' or r.user_id = (select auth.uid()))
     and (p_after is null or r.created_at > p_after)
   order by r.created_at
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;
revoke execute on function public.list_forum_replies(uuid, timestamptz, integer) from public, anon;
grant execute on function public.list_forum_replies(uuid, timestamptz, integer) to authenticated;

-- ---------------------------------------------------------------------------------------------------------
-- Writing
-- ---------------------------------------------------------------------------------------------------------
create or replace function public.add_forum_topic(p_category text, p_title text, p_body text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := private.require_full_account();
  v_title text := trim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g'));
  v_body text := private.forum_clean_text(p_body);
  v_recent integer;
  v_day integer;
  v_name text;
  v_avatar text;
  v_id uuid;
begin
  if p_category is null or p_category not in ('general','basics','sme','allotment','listing','business') then raise exception 'INVALID_CATEGORY'; end if;
  if char_length(v_title) < 8 then raise exception 'TITLE_TOO_SHORT' using hint = 'Write a title of at least 8 characters.'; end if;
  if char_length(v_title) > 120 then raise exception 'TITLE_TOO_LONG' using hint = 'Keep the title within 120 characters.'; end if;
  if char_length(v_body) < 2 then raise exception 'COMMENT_EMPTY' using hint = 'Write something first.'; end if;
  if char_length(v_body) > 1500 then raise exception 'COMMENT_TOO_LONG' using hint = 'Keep it within 1500 characters.'; end if;
  perform private.forum_refuse_links(v_title);
  perform private.forum_refuse_links(v_body);

  perform pg_advisory_xact_lock(hashtextextended('forum:' || v_uid::text, 0));
  select count(*) filter (where t.created_at > now() - interval '10 minutes'), count(*)
    into v_recent, v_day
    from public.forum_topics t where t.user_id = v_uid and t.created_at > now() - interval '24 hours';
  if v_recent >= 1 then raise exception 'COMMENT_RATE_LIMIT' using hint = 'You started a topic a moment ago. Please wait a few minutes.'; end if;
  if v_day >= 5 then raise exception 'COMMENT_RATE_LIMIT' using hint = 'You have started several topics today. Please try again tomorrow.'; end if;
  if exists (select 1 from public.forum_topics t where t.user_id = v_uid and lower(t.title) = lower(v_title) and t.created_at > now() - interval '7 days') then
    raise exception 'COMMENT_DUPLICATE' using hint = 'You already started this topic.';
  end if;

  select private.comment_author_name(p.display_name), private.comment_author_avatar(p.avatar_url) into v_name, v_avatar
    from public.profiles p where p.id = v_uid;
  insert into public.forum_topics (user_id, category, title, body, author_name, author_avatar)
  values (v_uid, p_category, v_title, v_body, coalesce(v_name, 'App user'), v_avatar)
  returning forum_topics.id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.add_forum_topic(text, text, text) from public, anon;
grant execute on function public.add_forum_topic(text, text, text) to authenticated;

create or replace function public.add_forum_reply(p_topic_id uuid, p_body text)
returns table (id uuid, body text, author_name text, author_avatar text, created_at timestamptz, mine boolean, hidden boolean)
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := private.require_full_account();
  v_body text := private.forum_clean_text(p_body);
  v_recent integer;
  v_day integer;
  v_name text;
  v_avatar text;
  v_id uuid;
begin
  if char_length(v_body) < 2 then raise exception 'COMMENT_EMPTY' using hint = 'Write something first.'; end if;
  if char_length(v_body) > 800 then raise exception 'COMMENT_TOO_LONG' using hint = 'Keep it within 800 characters.'; end if;
  perform private.forum_refuse_links(v_body);
  if not exists (select 1 from public.forum_topics t where t.id = p_topic_id and t.status = 'visible') then raise exception 'TOPIC_NOT_FOUND'; end if;

  perform pg_advisory_xact_lock(hashtextextended('forum:' || v_uid::text, 0));
  select count(*) filter (where r.created_at > now() - interval '10 minutes'), count(*)
    into v_recent, v_day
    from public.forum_replies r where r.user_id = v_uid and r.created_at > now() - interval '24 hours';
  if v_recent >= 5 then raise exception 'COMMENT_RATE_LIMIT' using hint = 'You are posting quickly. Please wait a few minutes.'; end if;
  if v_day >= 40 then raise exception 'COMMENT_RATE_LIMIT' using hint = 'You have posted a lot today. Please try again tomorrow.'; end if;
  if exists (select 1 from public.forum_replies r where r.user_id = v_uid and r.topic_id = p_topic_id and r.body = v_body and r.created_at > now() - interval '1 hour') then
    raise exception 'COMMENT_DUPLICATE' using hint = 'You already posted this.';
  end if;

  select private.comment_author_name(p.display_name), private.comment_author_avatar(p.avatar_url) into v_name, v_avatar
    from public.profiles p where p.id = v_uid;
  insert into public.forum_replies (topic_id, user_id, body, author_name, author_avatar)
  values (p_topic_id, v_uid, v_body, coalesce(v_name, 'App user'), v_avatar)
  returning forum_replies.id into v_id;
  update public.forum_topics t set last_activity_at = now() where t.id = p_topic_id;
  return query select r.id, r.body, r.author_name, r.author_avatar, r.created_at, true, false from public.forum_replies r where r.id = v_id;
end;
$$;
revoke execute on function public.add_forum_reply(uuid, text) from public, anon;
grant execute on function public.add_forum_reply(uuid, text) to authenticated;

-- A person deletes only their own post. Deleting a topic removes its replies with it.
create or replace function public.delete_forum_post(p_kind text, p_post_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare v_n integer;
begin
  if (select auth.uid()) is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if p_kind = 'topic' then
    delete from public.forum_topics t where t.id = p_post_id and t.user_id = (select auth.uid());
  elsif p_kind = 'reply' then
    delete from public.forum_replies r where r.id = p_post_id and r.user_id = (select auth.uid());
  else
    raise exception 'INVALID_KIND';
  end if;
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$$;
revoke execute on function public.delete_forum_post(text, uuid) from public, anon;
grant execute on function public.delete_forum_post(text, uuid) to authenticated;

-- Three different people reporting a post hides it until the team looks. A post the team put back is not
-- hidden by reports a second time.
create or replace function public.report_forum_post(p_kind text, p_post_id uuid, p_reason text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := private.require_full_account();
  v_owner uuid;
  v_reports integer;
begin
  if p_reason is null or p_reason not in ('spam','abuse','tips','false','other') then raise exception 'INVALID_REASON'; end if;
  if p_kind = 'topic' then select t.user_id into v_owner from public.forum_topics t where t.id = p_post_id;
  elsif p_kind = 'reply' then select r.user_id into v_owner from public.forum_replies r where r.id = p_post_id;
  else raise exception 'INVALID_KIND';
  end if;
  if v_owner is null then raise exception 'COMMENT_NOT_FOUND'; end if;
  if v_owner = v_uid then raise exception 'OWN_COMMENT' using hint = 'You can delete your own post instead.'; end if;
  if (select count(*) from public.forum_reports fr where fr.user_id = v_uid and fr.created_at > now() - interval '24 hours') >= 20 then
    raise exception 'REPORT_RATE_LIMIT' using hint = 'You have reported many posts today.';
  end if;
  insert into public.forum_reports (post_kind, post_id, user_id, reason) values (p_kind, p_post_id, v_uid, p_reason)
  on conflict (post_kind, post_id, user_id) do update set reason = excluded.reason;
  select count(*) into v_reports from public.forum_reports fr where fr.post_kind = p_kind and fr.post_id = p_post_id;
  if v_reports >= 3 then
    if p_kind = 'topic' then
      update public.forum_topics t set status = 'hidden', hidden_reason = 'reports' where t.id = p_post_id and t.status = 'visible' and t.hidden_reason is distinct from 'admin';
    else
      update public.forum_replies r set status = 'hidden', hidden_reason = 'reports' where r.id = p_post_id and r.status = 'visible' and r.hidden_reason is distinct from 'admin';
    end if;
  end if;
  return true;
end;
$$;
revoke execute on function public.report_forum_post(text, uuid, text) from public, anon;
grant execute on function public.report_forum_post(text, uuid, text) to authenticated;
