-- Home-screen AI assistant (16 Dec 2026): one row per question to the ask-assistant Edge Function.
-- It is the daily limit counter and the record the team reads to see what people ask. Written only by the function
-- (service role). Kept one year.

create table if not exists public.assistant_chat_log (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users (id) on delete set null,
  question    text not null check (char_length(question) between 1 and 500),
  answer      text check (answer is null or char_length(answer) <= 6000),
  outcome     text not null check (outcome in ('answered', 'refused', 'error')),
  tools       text[] not null default '{}',   -- the lookups the model made, in order
  lang        text,
  created_at  timestamptz not null default now()
);
create index if not exists assistant_chat_log_user_day_idx on public.assistant_chat_log (user_id, created_at desc);
create index if not exists assistant_chat_log_created_idx on public.assistant_chat_log (created_at desc);

alter table public.assistant_chat_log enable row level security;
drop policy if exists "assistant_log: read own" on public.assistant_chat_log;
drop policy if exists "assistant_log: admins read" on public.assistant_chat_log;
create policy "assistant_log: read own" on public.assistant_chat_log for select to authenticated using ((select auth.uid()) = user_id);
create policy "assistant_log: admins read" on public.assistant_chat_log for select to authenticated using (public.is_admin());
revoke all on public.assistant_chat_log from anon, authenticated;
grant select on public.assistant_chat_log to authenticated;

create or replace function private.prune_assistant_chat_log() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.assistant_chat_log where created_at < now() - interval '1 year';
  get diagnostics n = row_count;
  return n;
end $$;
do $$
begin
  if exists (select 1 from cron.job where jobname = 'ipobell-prune-assistant-log') then
    perform cron.unschedule('ipobell-prune-assistant-log');
  end if;
end $$;
select cron.schedule('ipobell-prune-assistant-log', '50 21 * * 0', $$ select private.prune_assistant_chat_log(); $$);
