// "My news": the topics a person follows and the alerts they get (functions/_shared/news.ts, migration
// 20261119000700). The table's rules are exercised against a real Postgres with supabase/scripts/local-test-db.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { isQuietHour, NEWS_ALERT_GAP_HOURS, NEWS_TOPICS, newsAlertFor, type StoredStory } from "../functions/_shared/news.ts";

const NOON = new Date("2026-11-19T06:30:00Z"); // 12:00 in India
const ago = (mins: number, from = NOON) => new Date(from.getTime() - mins * 60_000).toISOString();
const story = (topic: string, title: string, minsAgo: number): StoredStory => ({ topic, title, kind: "article", created_at: ago(minsAgo) });
const pref = (topics: string[], last: string | null = null) => ({ user_id: "u1", topics, last_notified_at: last });

test("no alerts at night in India, from 10 pm to 8 am", () => {
  const at = (ist: string) => new Date(`2026-11-19T${ist}:00+05:30`);
  assert.deepEqual(["07:59", "08:00", "12:00", "21:59", "22:00", "02:30"].map((t) => isQuietHour(at(t))), [true, false, false, false, true, true]);
  assert.equal(newsAlertFor(pref(["pharma"]), [story("pharma", "Acme Pharma files DRHP with SEBI", 10)], at("23:15")), null);
});

test("one new story on a followed topic gives an alert that names the topic and carries the headline", () => {
  const a = newsAlertFor(pref(["pharma", "it"]), [story("pharma", "Acme Pharma files DRHP with SEBI", 20), story("energy", "Solar maker sets price band", 5)], NOON);
  assert.deepEqual({ title: a?.title, body: a?.body, count: a?.count }, { title: "New in Pharma / Healthcare", body: "Acme Pharma files DRHP with SEBI", count: 1 });
});

test("several stories are counted once each, newest first, however many topics or publishers carry them", () => {
  const stories = [
    story("ipo", "Acme Pharma files DRHP with SEBI", 30), story("pharma", "Acme Pharma files DRHP with SEBI", 30), story("pharma", "Acme Pharma files DRHP with SEBI!", 28),
    story("it", "Beta Software IPO opens Monday", 10), story("sme", "Gamma SME IPO lists at a premium", 50),
  ];
  const a = newsAlertFor(pref(["ipo", "pharma", "it", "sme"]), stories, NOON);
  assert.equal(a?.count, 3);
  assert.equal(a?.title, "3 new stories: IT / Software Services, Pharma / Healthcare +2");
  assert.equal(a?.body, "Beta Software IPO opens Monday  ·  and 2 more");
});

test("nothing new on the followed topics means no alert", () => {
  assert.equal(newsAlertFor(pref(["textile"]), [story("pharma", "Acme Pharma files DRHP with SEBI", 20)], NOON), null);
  assert.equal(newsAlertFor(pref([]), [story("pharma", "Acme Pharma files DRHP with SEBI", 20)], NOON), null);
  assert.equal(newsAlertFor(pref(["pharma"]), [], NOON), null);
});

test("a person is alerted at most once in the gap, and never about a story they were already told of", () => {
  const stories = [story("pharma", "Acme Pharma files DRHP with SEBI", 20)];
  assert.equal(newsAlertFor(pref(["pharma"], ago(60)), stories, NOON), null); // alerted an hour ago
  assert.equal(newsAlertFor(pref(["pharma"], ago(NEWS_ALERT_GAP_HOURS * 60 + 1)), stories, NOON)?.count, 1); // gap has passed
  // stories older than the gap are not brought up for someone who has just switched alerts on
  assert.equal(newsAlertFor(pref(["pharma"]), [story("pharma", "Old story about an IPO", NEWS_ALERT_GAP_HOURS * 60 + 30)], NOON), null);
});

test("the same alert cannot be sent twice in one gap, and a long headline is cut", () => {
  const stories = [story("pharma", `Acme Pharma IPO ${"very ".repeat(60)}long headline`, 20)];
  const a = newsAlertFor(pref(["pharma"]), stories, NOON)!;
  const b = newsAlertFor(pref(["pharma"]), stories, new Date(NOON.getTime() + 10 * 60_000))!;
  assert.equal(a.dedupeKey, b.dedupeKey);
  assert.match(a.dedupeKey, /^news:u1:\d+$/);
  assert.ok(a.body.length <= 140);
  assert.ok(a.body.endsWith("…"));
});

const sql = readFileSync(new URL("../migrations/20261119000700_news_preferences.sql", import.meta.url), "utf8");
const code = sql.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
const fn = readFileSync(new URL("../functions/sync-news/index.ts", import.meta.url), "utf8");

test("the table accepts exactly the topics the app offers", () => {
  const allowed = /topics <@ array\[([^\]]+)\]::text\[\]/.exec(code)![1].replace(/'/g, "").split(",").map((s) => s.trim());
  assert.deepEqual(allowed, [...NEWS_TOPICS.map((t) => t.key), "videos"]);
});

test("a user reads and writes only their own row, and cannot write the server's timestamp", () => {
  assert.match(code, /user_id\s+uuid primary key references auth\.users \(id\) on delete cascade/);
  assert.match(code, /for all to authenticated\s+using \(user_id = \(select auth\.uid\(\)\)\) with check \(user_id = \(select auth\.uid\(\)\)\)/);
  assert.match(code, /revoke all on public\.news_preferences from anon, authenticated/);
  assert.match(code, /grant insert \(user_id, topics, notify\) on public\.news_preferences to authenticated/);
  assert.match(code, /grant update \(topics, notify\) on public\.news_preferences to authenticated/);
  assert.doesNotMatch(code, /grant (update|insert|all) on|to anon/);
  assert.doesNotMatch(code, /alter table public\.(?!news_preferences)|drop table|create or replace/i);
});

test("alerts go only to people who switched them on, never on a dry or partial run, and cannot fail the news run", () => {
  assert.match(fn, /if \(!body\.dry && !wanted && !isQuietHour\(now\)\)/);
  assert.match(fn, /\.from\("news_preferences"\)\.select\("user_id, topics, last_notified_at"\)\.eq\("notify", true\)/);
  assert.match(fn, /\.eq\("hidden", false\)\.gt\("created_at", since\)/); // a hidden headline is never alerted
  assert.match(fn, /dispatchToUser\(admin, pref\.user_id, \{ type: "news"/);
  assert.match(fn, /catch \(e\) \{\s+alerts\.error =/);
});
