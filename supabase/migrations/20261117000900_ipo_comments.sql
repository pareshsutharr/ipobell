-- Comments on an IPO (17 Nov 2026).
--
-- Any signed-in app user can read the comments on an IPO. Writing one needs a real account (not a guest).
-- A comment shows the writer's display name and profile picture as they were when it was posted; the app never
-- receives the writer's account id, e-mail or phone.
--
--   public.ipo_comments          the comments (visible or hidden)
--   public.ipo_comment_reports   one report per person and comment; three reports hide a comment until the team looks
--   list_ipo_comments()          what the app reads: text, name, picture, time, and whether it is the reader's own
--   add_ipo_comment()            posts a comment: length, no links or phone numbers, a limit on how fast one can post
--   delete_ipo_comment()         removes the caller's own comment
--   report_ipo_comment()         reports someone else's comment
-- Admins can read everything, hide, unhide and delete (admin panel → Comments).
-- Additive: no existing table is changed.

create table if not exists public.ipo_comments (
  id            uuid primary key default gen_random_uuid(),
  ipo_id        uuid not null references public.ipos (id) on delete cascade,
  user_id       uuid not null references auth.users (id) on delete cascade,   -- deleting the account removes the comments
  body          text not null check (char_length(body) between 1 and 500),
  author_name   text not null check (char_length(author_name) between 1 and 40),
  author_avatar text check (author_avatar is null or char_length(author_avatar) <= 600),
  status        text not null default 'visible' check (status in ('visible','hidden')),
  hidden_reason text check (hidden_reason is null or hidden_reason in ('reports','admin')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists ipo_comments_ipo_idx on public.ipo_comments (ipo_id, created_at desc) where status = 'visible';
create index if not exists ipo_comments_user_idx on public.ipo_comments (user_id, created_at desc);
drop trigger if exists ipo_comments_set_updated_at on public.ipo_comments;
create trigger ipo_comments_set_updated_at before update on public.ipo_comments
  for each row execute function public.set_updated_at();

create table if not exists public.ipo_comment_reports (
  comment_id  uuid not null references public.ipo_comments (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  reason      text not null check (reason in ('spam','abuse','tips','false','other')),
  created_at  timestamptz not null default now(),
  primary key (comment_id, user_id)
);

alter table public.ipo_comments enable row level security;
alter table public.ipo_comment_reports enable row level security;
-- App users go through the functions below; only admins use the tables directly.
drop policy if exists "ipo_comments: admins read" on public.ipo_comments;
drop policy if exists "ipo_comments: admins update" on public.ipo_comments;
drop policy if exists "ipo_comments: admins delete" on public.ipo_comments;
drop policy if exists "ipo_comment_reports: admins read" on public.ipo_comment_reports;
create policy "ipo_comments: admins read" on public.ipo_comments for select to authenticated using (public.is_admin());
create policy "ipo_comments: admins update" on public.ipo_comments for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "ipo_comments: admins delete" on public.ipo_comments for delete to authenticated using (public.is_admin());
create policy "ipo_comment_reports: admins read" on public.ipo_comment_reports for select to authenticated using (public.is_admin());
revoke all on public.ipo_comments, public.ipo_comment_reports from anon, authenticated;
grant select, delete on public.ipo_comments to authenticated;            -- admins only, by policy
grant update (status, hidden_reason) on public.ipo_comments to authenticated;   -- admins only, by policy
grant select on public.ipo_comment_reports to authenticated;             -- admins only, by policy

-- The name shown with a comment: the display name, never an e-mail address.
create or replace function private.comment_author_name(p_name text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(left(trim(regexp_replace(split_part(coalesce(p_name, ''), '@', 1), '\s+', ' ', 'g')), 40), ''), 'App user');
$$;

-- The picture shown with a comment: one of the app's avatars, or an https picture address. Anything else: none.
create or replace function private.comment_author_avatar(p_avatar text) returns text
language sql immutable set search_path = '' as $$
  select case when p_avatar ~ '^preset:[a-z_]{2,30}$' then p_avatar
              when p_avatar ~ '^https://[^\s"''<>]+$' and char_length(p_avatar) <= 600 then p_avatar
              else null end;
$$;

-- What the app reads. Newest first; `p_before` pages back. Hidden comments are shown only to their writer.
create or replace function public.list_ipo_comments(p_ipo_id uuid, p_before timestamptz default null, p_limit integer default 30)
returns table (id uuid, body text, author_name text, author_avatar text, created_at timestamptz, mine boolean, hidden boolean)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.body, c.author_name, c.author_avatar, c.created_at,
         c.user_id = (select auth.uid()) as mine,
         c.status = 'hidden' as hidden
    from public.ipo_comments c
   where c.ipo_id = p_ipo_id
     and (c.status = 'visible' or c.user_id = (select auth.uid()))
     and (p_before is null or c.created_at < p_before)
   order by c.created_at desc
   limit least(greatest(coalesce(p_limit, 30), 1), 50);
$$;
revoke execute on function public.list_ipo_comments(uuid, timestamptz, integer) from public, anon;
grant execute on function public.list_ipo_comments(uuid, timestamptz, integer) to authenticated;

-- How many visible comments an IPO has (for the icon on the IPO page).
create or replace function public.ipo_comment_count(p_ipo_id uuid)
returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from public.ipo_comments c where c.ipo_id = p_ipo_id and c.status = 'visible';
$$;
revoke execute on function public.ipo_comment_count(uuid) from public, anon;
grant execute on function public.ipo_comment_count(uuid) to authenticated;

-- Post a comment.
create or replace function public.add_ipo_comment(p_ipo_id uuid, p_body text)
returns table (id uuid, body text, author_name text, author_avatar text, created_at timestamptz, mine boolean, hidden boolean)
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := private.require_full_account();
  v_body text := trim(regexp_replace(regexp_replace(coalesce(p_body, ''), '[ \t]+', ' ', 'g'), '(\s*\n\s*){3,}', E'\n\n', 'g'));
  v_recent integer;
  v_day integer;
  v_name text;
  v_avatar text;
  v_id uuid;
begin
  if char_length(v_body) < 2 then raise exception 'COMMENT_EMPTY' using hint = 'Write something first.'; end if;
  if char_length(v_body) > 500 then raise exception 'COMMENT_TOO_LONG' using hint = 'Keep it within 500 characters.'; end if;
  -- no links and no phone numbers: the two things spam and paid "tips" always carry
  if v_body ~* '(https?://|www\.|\mt\.me/|\mwa\.me/|\.(com|in|net|org|io|co)(\M|/))' or v_body ~ '(^|[^0-9])[6-9][0-9]{4}[ -]?[0-9]{5}([^0-9]|$)' then
    raise exception 'COMMENT_HAS_LINK' using hint = 'Links and phone numbers are not allowed in comments.';
  end if;
  if not exists (select 1 from public.ipos i where i.id = p_ipo_id) then raise exception 'IPO_NOT_FOUND'; end if;

  -- one post at a time per person, so two taps cannot both pass the limits
  perform pg_advisory_xact_lock(hashtextextended('comment:' || v_uid::text, 0));
  select count(*) filter (where c.created_at > now() - interval '10 minutes'), count(*) filter (where c.created_at > now() - interval '24 hours')
    into v_recent, v_day
    from public.ipo_comments c where c.user_id = v_uid and c.created_at > now() - interval '24 hours';
  if v_recent >= 5 then raise exception 'COMMENT_RATE_LIMIT' using hint = 'You are posting quickly. Please wait a few minutes.'; end if;
  if v_day >= 40 then raise exception 'COMMENT_RATE_LIMIT' using hint = 'You have posted a lot today. Please try again tomorrow.'; end if;
  if exists (select 1 from public.ipo_comments c where c.user_id = v_uid and c.ipo_id = p_ipo_id and c.body = v_body and c.created_at > now() - interval '1 hour') then
    raise exception 'COMMENT_DUPLICATE' using hint = 'You already posted this.';
  end if;

  select private.comment_author_name(p.display_name), private.comment_author_avatar(p.avatar_url) into v_name, v_avatar
    from public.profiles p where p.id = v_uid;
  insert into public.ipo_comments (ipo_id, user_id, body, author_name, author_avatar)
  values (p_ipo_id, v_uid, v_body, coalesce(v_name, 'App user'), v_avatar)
  returning ipo_comments.id into v_id;
  return query select c.id, c.body, c.author_name, c.author_avatar, c.created_at, true, false from public.ipo_comments c where c.id = v_id;
end;
$$;
revoke execute on function public.add_ipo_comment(uuid, text) from public, anon;
grant execute on function public.add_ipo_comment(uuid, text) to authenticated;

-- Remove one's own comment. True if a comment was removed.
create or replace function public.delete_ipo_comment(p_comment_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare v_n integer;
begin
  if (select auth.uid()) is null then raise exception 'NOT_AUTHENTICATED'; end if;
  delete from public.ipo_comments c where c.id = p_comment_id and c.user_id = (select auth.uid());
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$$;
revoke execute on function public.delete_ipo_comment(uuid) from public, anon;
grant execute on function public.delete_ipo_comment(uuid) to authenticated;

-- Report someone else's comment. Three reports from different people hide it until the team has looked.
create or replace function public.report_ipo_comment(p_comment_id uuid, p_reason text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := private.require_full_account();
  v_owner uuid;
  v_reports integer;
begin
  if p_reason is null or p_reason not in ('spam','abuse','tips','false','other') then raise exception 'INVALID_REASON'; end if;
  select c.user_id into v_owner from public.ipo_comments c where c.id = p_comment_id;
  if v_owner is null then raise exception 'COMMENT_NOT_FOUND'; end if;
  if v_owner = v_uid then raise exception 'OWN_COMMENT' using hint = 'You can delete your own comment instead.'; end if;
  if (select count(*) from public.ipo_comment_reports r where r.user_id = v_uid and r.created_at > now() - interval '24 hours') >= 20 then
    raise exception 'REPORT_RATE_LIMIT' using hint = 'You have reported many comments today.';
  end if;
  insert into public.ipo_comment_reports (comment_id, user_id, reason) values (p_comment_id, v_uid, p_reason)
  on conflict (comment_id, user_id) do update set reason = excluded.reason;
  select count(*) into v_reports from public.ipo_comment_reports r where r.comment_id = p_comment_id;
  if v_reports >= 3 then
    -- a comment the team has already looked at and put back stays visible
    update public.ipo_comments c set status = 'hidden', hidden_reason = 'reports'
     where c.id = p_comment_id and c.status = 'visible' and c.hidden_reason is distinct from 'admin';
  end if;
  return true;
end;
$$;
revoke execute on function public.report_ipo_comment(uuid, text) from public, anon;
grant execute on function public.report_ipo_comment(uuid, text) to authenticated;
