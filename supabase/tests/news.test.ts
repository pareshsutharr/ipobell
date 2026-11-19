// News headlines: reading a feed into rows (functions/_shared/news.ts) and the table they are stored in
// (migration 20261119000200). The table's rules are exercised against a real Postgres with local-test-db.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { decodeEntities, feedUrl, keepSince, NEWS_FEED_DAYS, NEWS_KEEP_DAYS, NEWS_MAX_PER_TOPIC, NEWS_TOPICS, parseFeed } from "../functions/_shared/news.ts";

const NOW = new Date("2026-11-19T06:00:00Z");
const item = (o: { title?: string; guid?: string; link?: string; date?: string; source?: string | null; sourceUrl?: string }) =>
  `<item><title>${o.title ?? "Acme Tools IPO opens for subscription on Monday - Mint"}</title><link>${o.link ?? "https://news.google.com/rss/articles/abc?oc=5"}</link><guid isPermaLink="false">${o.guid ?? "g1"}</guid><pubDate>${o.date ?? "Thu, 19 Nov 2026 05:01:15 GMT"}</pubDate><description>&lt;a href="https://x.test"&gt;ignored&lt;/a&gt;</description>${o.source === null ? "" : `<source url="${o.sourceUrl ?? "https://www.livemint.com"}">${o.source ?? "Mint"}</source>`}</item>`;
const feed = (...items: string[]) => `<?xml version="1.0"?><rss version="2.0"><channel><title>x</title>${items.join("")}</channel></rss>`;

test("a headline becomes one row: title without the publisher, publisher, link and time", () => {
  assert.deepEqual(parseFeed(feed(item({})), "ipo", NOW), [
    { guid: "g1", topic: "ipo", title: "Acme Tools IPO opens for subscription on Monday", source: "Mint", source_url: "https://www.livemint.com", url: "https://news.google.com/rss/articles/abc?oc=5", published_at: "2026-11-19T05:01:15.000Z" },
  ]);
});

test("the publisher is read from the end of the title when the feed gives no source", () => {
  const [row] = parseFeed(feed(item({ source: null, title: "Acme Tools IPO - what the DRHP says - Business Standard" })), "ipo", NOW);
  assert.equal(row.title, "Acme Tools IPO - what the DRHP says");
  assert.equal(row.source, "Business Standard");
  assert.equal(row.source_url, null);
  assert.deepEqual(parseFeed(feed(item({ source: null, title: "Acme Tools IPO opens for subscription" })), "ipo", NOW), []); // no publisher at all
});

test("entities and markup in a headline are turned into plain text", () => {
  const [row] = parseFeed(feed(item({ title: "M&amp;amp;M arm&#39;s &lt;b&gt;IPO&lt;/b&gt; gets SEBI nod &#x2014; report - Mint" })), "ipo", NOW);
  assert.equal(row.title, "M&M arm's IPO gets SEBI nod — report");
  assert.equal(decodeEntities("&quot;a&quot; &amp; &apos;b&apos; &unknown; &#0; &#99999999;"), `"a" & 'b' &unknown;  `);
  const [cdata] = parseFeed(feed(item({ title: "<![CDATA[Acme Tools IPO: issue fully subscribed on day 2 - Mint]]>" })), "ipo", NOW);
  assert.equal(cdata.title, "Acme Tools IPO: issue fully subscribed on day 2");
});

test("headlines that are not about a public issue are left out", () => {
  const rows = parseFeed(feed(
    item({ guid: "a", title: "Pharma exports rise 12% in October - Mint" }),
    item({ guid: "b", title: "Acme Pharma files DRHP with SEBI for Rs 500 crore issue - Mint" }),
    item({ guid: "c", title: "Why the grey market premium of Acme has cooled - Mint" }),
    item({ guid: "d", title: "Solar maker to list on NSE Emerge next week - Mint" }),
    item({ guid: "e", title: "Monsoon forecast lifts tractor makers - Mint" }),
  ), "pharma", NOW);
  assert.deepEqual(rows.map((r) => r.guid).sort(), ["b", "c", "d"]);
});

test("bad links, bad times and duplicates are left out", () => {
  const rows = parseFeed(feed(
    item({ guid: "ok" }),
    item({ guid: "ok" }), // the same headline twice in one feed
    item({ guid: "http", link: "http://news.example.test/a" }),
    item({ guid: "js", link: "javascript:alert(1)" }),
    item({ guid: "space", link: "https://news.example.test/a b" }),
    item({ guid: "old", date: "Sat, 14 Nov 2026 05:00:00 GMT" }),
    item({ guid: "future", date: "Fri, 20 Nov 2026 05:00:00 GMT" }),
    item({ guid: "nodate", date: "soon" }),
    item({ guid: "" }),
    item({ guid: "short", title: "IPO - Mint" }),
    item({ guid: "x".repeat(601) }),
  ), "ipo", NOW);
  assert.deepEqual(rows.map((r) => r.guid), ["ok"]);
});

test("a publisher address that is not https is dropped, the headline is kept", () => {
  const [row] = parseFeed(feed(item({ sourceUrl: "http://plain.example.test" })), "ipo", NOW);
  assert.equal(row.source_url, null);
  assert.equal(row.source, "Mint");
});

test("newest first, and never more than the limit per topic", () => {
  const many = Array.from({ length: NEWS_MAX_PER_TOPIC + 15 }, (_, i) => item({ guid: `g${i}`, date: new Date(NOW.getTime() - (i + 1) * 60_000).toUTCString() }));
  const rows = parseFeed(feed(...many.reverse()), "ipo", NOW);
  assert.equal(rows.length, NEWS_MAX_PER_TOPIC);
  assert.equal(rows[0].guid, "g0");
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].published_at >= rows[i].published_at);
});

test("an empty or broken feed gives no rows and does not throw", () => {
  for (const xml of ["", "<html>blocked</html>", "<rss><channel></channel></rss>", "<item><title>IPO"]) assert.deepEqual(parseFeed(xml, "ipo", NOW), []);
});

test("every topic has a unique key the table accepts, and asks only for recent Indian IPO news", () => {
  const keys = NEWS_TOPICS.map((t) => t.key);
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual(keys.slice(0, 2), ["ipo", "sme"]);
  for (const t of NEWS_TOPICS) {
    assert.match(t.key, /^[a-z]{2,20}$/);
    assert.match(t.query, /IPO/);
    const url = new URL(feedUrl(t));
    assert.equal(url.origin + url.pathname, "https://news.google.com/rss/search");
    assert.equal(url.searchParams.get("q"), `${t.query} when:${NEWS_FEED_DAYS}d`);
    assert.equal(url.searchParams.get("gl"), "IN");
  }
});

test("headlines are kept for three weeks", () => {
  assert.equal(NEWS_KEEP_DAYS, 21);
  assert.equal(keepSince(NOW), "2026-10-29T06:00:00.000Z");
});

const sql = readFileSync(new URL("../migrations/20261119000200_news_items.sql", import.meta.url), "utf8");
const code = sql.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
const fn = readFileSync(new URL("../functions/sync-news/index.ts", import.meta.url), "utf8");

test("the table stores a headline and a link, and no article text", () => {
  const columns = [...(/create table if not exists public\.news_items \(([\s\S]*?)\n\);/.exec(code)?.[1] ?? "").matchAll(/^\s+([a-z_]+)\s+(?:bigint|text|timestamptz|boolean)/gm)].map((m) => m[1]);
  assert.deepEqual(columns, ["id", "guid", "topic", "title", "source", "source_url", "url", "published_at", "hidden", "created_at"]);
  assert.match(code, /unique \(guid, topic\)/);
  assert.match(code, /url\s+text not null check \(url ~ '\^https:\/\/'/);
});

test("anyone reads visible headlines; only the server writes; an admin can change the hidden flag and nothing else", () => {
  assert.match(code, /create policy "news: read visible" on public\.news_items for select to anon, authenticated using \(not hidden\)/);
  assert.match(code, /create policy "news: admins hide" on public\.news_items for update to authenticated using \(public\.is_admin\(\)\) with check \(public\.is_admin\(\)\)/);
  assert.match(code, /revoke all on public\.news_items from anon, authenticated/);
  assert.match(code, /grant update \(hidden\) on public\.news_items to authenticated/);
  assert.doesNotMatch(code, /grant (insert|delete|all)/);
  assert.doesNotMatch(code, /for (insert|delete)/);
});

test("adds a table, a setting and a job: nothing existing is altered", () => {
  assert.doesNotMatch(code, /drop table|alter table public\.(?!news_items)|create or replace (function|view)|^\s*(update|delete from) /im);
  assert.match(code, /on conflict \(key\) do nothing/);
  assert.match(code, /cron\.schedule\(\s*'ipobell-sync-news',\s*'35 \*\/3 \* \* \*'/);
  assert.match(code, /private\.invoke_edge_function\('sync-news'/);
});

test("the function is for trusted callers, can be switched off, writes nothing on a dry run and removes old headlines", () => {
  assert.match(fn, /if \(!isTrustedCaller\(req\)\) return error\("Unauthorized", 401\)/);
  assert.match(fn, /enabled === false && !body\.dry/);
  assert.match(fn, /rows\.length && !body\.dry/);
  assert.match(fn, /onConflict: "guid,topic", ignoreDuplicates: true/); // a hidden headline is not brought back
  assert.match(fn, /\.delete\(\)\.lt\("published_at", keepSince\(now\)\)/);
  assert.match(fn, /AbortSignal\.timeout/);
});
