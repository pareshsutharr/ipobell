// sync-news — reads IPO headlines from Google News and stores them for the app's News screen.
//
// POST {}                    → called by pg_cron every 3 hours (x-cron-secret)
// POST { "dry": true }       → reads the feeds and returns what it would store; writes nothing
// POST { "topics": ["ipo"] } → only these topics
//
// Stored per headline: title, publisher, link, time and topic. No article text. Headlines older than
// NEWS_KEEP_DAYS are deleted on each run. Switch off without a deploy: app_settings['news'] = { "enabled": false }.
// Trusted callers only (x-cron-secret or service-role bearer).

import { adminClient, isTrustedCaller } from "../_shared/auth.ts";
import { error, handleOptions, json, readJson, sleep } from "../_shared/http.ts";
import { feedUrl, keepSince, NEWS_TOPICS, parseFeed, type NewsRow } from "../_shared/news.ts";

const FETCH_TIMEOUT_MS = 15_000;
const PAUSE_BETWEEN_FEEDS_MS = 400;

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;
  if (req.method !== "POST") return error("Method not allowed", 405);
  if (!isTrustedCaller(req)) return error("Unauthorized", 401);

  const body = await readJson<{ dry?: boolean; topics?: unknown }>(req);
  const admin = adminClient();
  const now = new Date();

  const { data: setting } = await admin.from("app_settings").select("value").eq("key", "news").maybeSingle();
  if ((setting?.value as { enabled?: boolean } | undefined)?.enabled === false && !body.dry) return json({ ok: true, skipped: "switched off" });

  const wanted = Array.isArray(body.topics) ? new Set(body.topics.filter((t): t is string => typeof t === "string")) : null;
  const topics = wanted ? NEWS_TOPICS.filter((t) => wanted.has(t.key)) : NEWS_TOPICS;

  const perTopic: Record<string, { read: number; stored: number; error?: string }> = {};
  let stored = 0;
  for (const topic of topics) {
    let rows: NewsRow[] = [];
    try {
      const res = await fetch(feedUrl(topic), { headers: { "user-agent": "feed-reader", accept: "application/rss+xml, application/xml" }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (!res.ok) throw new Error(`feed answered ${res.status}`);
      rows = parseFeed(await res.text(), topic.key, now);
    } catch (e) {
      perTopic[topic.key] = { read: 0, stored: 0, error: e instanceof Error ? e.message : String(e) };
      continue;
    }
    perTopic[topic.key] = { read: rows.length, stored: 0 };
    if (rows.length && !body.dry) {
      const { data, error: upErr } = await admin.from("news_items").upsert(rows, { onConflict: "guid,topic", ignoreDuplicates: true }).select("id");
      if (upErr) perTopic[topic.key].error = upErr.message;
      else {
        perTopic[topic.key].stored = data?.length ?? 0;
        stored += data?.length ?? 0;
      }
    }
    await sleep(PAUSE_BETWEEN_FEEDS_MS);
  }

  let removed = 0;
  if (!body.dry) {
    const { data } = await admin.from("news_items").delete().lt("published_at", keepSince(now)).select("id");
    removed = data?.length ?? 0;
  }
  const failed = Object.values(perTopic).filter((t) => t.error).length;
  return json({ ok: failed < topics.length, dry: Boolean(body.dry), stored, removed, failed, topics: perTopic }, failed === topics.length && topics.length > 0 ? 502 : 200);
});
