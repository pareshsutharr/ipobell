-- The notification list in the app (the bell at the top of the IPO list): the alerts sent in the last 30 days that
-- the signed-in person could have received.
--
-- notification_log stays closed to the app (no table grants, no policies). This function is the only way in, and
-- it only ever returns:
--   * general alerts (sent to everyone who asked for that kind): rows with no user_id in `data`
--   * the caller's own personal alerts (allotment result, my-news): rows whose data.user_id is the caller
-- Another person's personal alert is never returned, and user_id is removed from what is returned.
-- It only reads. Nothing that the sync or the notification functions write is changed.

create or replace function public.my_notifications(p_limit integer default 50)
returns table (id uuid, type text, title text, body text, data jsonb, sent_at timestamptz, ipo_slug text)
language sql
stable
security definer
set search_path = public
as $$
  select n.id, n.type, n.title, n.body, n.data - 'user_id', coalesce(n.sent_at, n.created_at), i.slug
  from public.notification_log n
  left join public.ipos i on i.id = n.ipo_id
  where auth.uid() is not null
    and n.status = 'sent'
    and coalesce(n.sent_at, n.created_at) > now() - interval '30 days'
    and (not (n.data ? 'user_id') or n.data ->> 'user_id' = auth.uid()::text)
  order by coalesce(n.sent_at, n.created_at) desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
$$;

revoke all on function public.my_notifications(integer) from public, anon;
grant execute on function public.my_notifications(integer) to authenticated;

comment on function public.my_notifications(integer) is
  'Alerts of the last 30 days for the signed-in person: general alerts plus their own personal ones. Read-only.';
