// sync-news — reads IPO headlines from Google News and stores them for the app's News screen.
//
// POST {}                    → called by pg_cron every hour (x-cron-secret)
// POST { "dry": true }       → reads the feeds and returns what it would store; writes nothing
// POST { "topics": ["ipo"] } → only these topics
//
// Reads three kinds of feed: Google News search per topic, publishers' own feeds (these carry a picture), and
// the YouTube channels listed in app_settings['news'].youtube_channels = [{ "id": "UC…", "name": "…", "all": true }].
// Stored per headline: title, publisher, link, time, topic and the address of the publisher's picture. No article
// text is stored and no picture or video is copied. Headlines older than
// NEWS_KEEP_DAYS are deleted on each run. Switch off without a deploy: app_settings['news'] = { "enabled": false }.
// Trusted callers only (x-cron-secret or service-role bearer).

import { adminClient, isTrustedCaller } from "../_shared/auth.ts";
import { error, handleOptions, json, readJson, sleep } from "../_shared/http.ts";
import { dispatchToUser } from "../_shared/notify.ts";
import { channelFeedUrl, feedUrl, keepSince, NEWS_TOPICS, parseChannelFeed, NEWS_ALERT_GAP_HOURS, isQuietHour, newsAlertFor, parseFeed, PUBLISHER_FEEDS, readChannels, withSectorCopies, type NewsPreference, type NewsRow, type StoredStory } from "../_shared/news.ts";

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

  // One feed: fetch, read, store. A feed that fails is reported and the others carry on.
  // `refresh` rewrites a headline already stored (its picture and summary may have been added since); it never
  // touches the hidden flag, so a headline the team hid stays hidden.
  const run = async (name: string, url: string, read: (xml: string) => NewsRow[], refresh = false) => {
    let rows: NewsRow[] = [];
    try {
      const res = await fetch(url, { headers: { "user-agent": "feed-reader", accept: "application/rss+xml, application/atom+xml, application/xml" }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (!res.ok) throw new Error(`feed answered ${res.status}`);
      rows = read(await res.text());
    } catch (e) {
      perTopic[name] = { read: 0, stored: 0, error: e instanceof Error ? e.message : String(e) };
      return;
    }
    perTopic[name] = { read: rows.length, stored: 0 };
    if (rows.length && !body.dry) {
      const { data, error: upErr } = await admin.from("news_items").upsert(rows, { onConflict: "guid,topic", ignoreDuplicates: !refresh }).select("id");
      if (upErr) perTopic[name].error = upErr.message;
      else {
        perTopic[name].stored = data?.length ?? 0;
        stored += data?.length ?? 0;
      }
    }
    await sleep(PAUSE_BETWEEN_FEEDS_MS);
  };

  // Publishers first: their items carry a picture, and a headline already stored is not replaced by a later copy.
  if (!wanted || wanted.has("ipo")) {
    for (const feed of PUBLISHER_FEEDS) await run(`publisher:${feed.source}`, feed.url, (xml) => withSectorCopies(parseFeed(xml, "ipo", now, feed)), true);
  }
  for (const topic of topics) await run(topic.key, feedUrl(topic), (xml) => parseFeed(xml, topic.key, now));
  if (!wanted || wanted.has("videos")) {
    for (const channel of readChannels(setting?.value)) await run(`video:${channel.name}`, channelFeedUrl(channel), (xml) => parseChannelFeed(xml, channel, now));
  }

  let removed = 0;
  if (!body.dry) {
    const { data } = await admin.from("news_items").delete().lt("published_at", keepSince(now)).select("id");
    removed = data?.length ?? 0;
  }
  // Tell the people who asked: one alert per person at most every few hours, never at night, and only when a
  // story on a topic they follow has arrived since their last alert. A failure here never fails the run.
  const alerts = { sent: 0, skipped: 0, error: null as string | null };
  if (!body.dry && !wanted && !isQuietHour(now)) {
    try {
      const since = new Date(now.getTime() - NEWS_ALERT_GAP_HOURS * 3_600_000).toISOString();
      const [{ data: fresh }, { data: prefs }] = await Promise.all([
        admin.from("news_items").select("topic, title, kind, created_at").eq("hidden", false).gt("created_at", since).order("created_at", { ascending: false }).limit(1000),
        admin.from("news_preferences").select("user_id, topics, last_notified_at").eq("notify", true).limit(5000),
      ]);
      const stories = (fresh ?? []) as StoredStory[];
      if (stories.length) {
        for (const pref of (prefs ?? []) as NewsPreference[]) {
          const alert = newsAlertFor(pref, stories, now);
          if (!alert) {
            alerts.skipped++;
            continue;
          }
          const out = await dispatchToUser(admin, pref.user_id, { type: "news", ipoId: null, slug: null, dedupeKey: alert.dedupeKey, title: alert.title, body: alert.body, data: { url: "beipoready://headlines" } }, null);
          await admin.from("news_preferences").update({ last_notified_at: now.toISOString() }).eq("user_id", pref.user_id);
          if (out.sent) alerts.sent++;
          else alerts.skipped++;
        }
      }
    } catch (e) {
      alerts.error = e instanceof Error ? e.message : String(e);
    }
  }

  const feeds = Object.keys(perTopic).length;
  const failed = Object.values(perTopic).filter((t) => t.error).length;
  return json({ ok: failed < feeds, dry: Boolean(body.dry), stored, removed, failed, alerts, topics: perTopic }, failed === feeds && feeds > 0 ? 502 : 200);
});
