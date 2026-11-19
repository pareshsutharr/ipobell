// News headlines: reading a feed into rows (functions/_shared/news.ts) and the table they are stored in
// (migration 20261119000200). The table's rules are exercised against a real Postgres with local-test-db.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { topicsFor, withSectorCopies, itemSummary, SUMMARY_MAX, channelFeedUrl, decodeEntities, feedUrl, keepSince, NEWS_FEED_DAYS, NEWS_KEEP_DAYS, NEWS_MAX_PER_TOPIC, NEWS_TOPICS, parseChannelFeed, parseFeed, PUBLISHER_FEEDS, readChannels, VIDEO_TOPIC } from "../functions/_shared/news.ts";

const NOW = new Date("2026-11-19T06:00:00Z");
const item = (o: { title?: string; guid?: string; link?: string; date?: string; source?: string | null; sourceUrl?: string }) =>
  `<item><title>${o.title ?? "Acme Tools IPO opens for subscription on Monday - Mint"}</title><link>${o.link ?? "https://news.google.com/rss/articles/abc?oc=5"}</link><guid isPermaLink="false">${o.guid ?? "g1"}</guid><pubDate>${o.date ?? "Thu, 19 Nov 2026 05:01:15 GMT"}</pubDate><description>&lt;a href="https://x.test"&gt;ignored&lt;/a&gt;</description>${o.source === null ? "" : `<source url="${o.sourceUrl ?? "https://www.livemint.com"}">${o.source ?? "Mint"}</source>`}</item>`;
const feed = (...items: string[]) => `<?xml version="1.0"?><rss version="2.0"><channel><title>x</title>${items.join("")}</channel></rss>`;

test("a headline becomes one row: title without the publisher, publisher, link and time", () => {
  assert.deepEqual(parseFeed(feed(item({})), "ipo", NOW), [
    { guid: "g1", topic: "ipo", title: "Acme Tools IPO opens for subscription on Monday", source: "Mint", source_url: "https://www.livemint.com", url: "https://news.google.com/rss/articles/abc?oc=5", published_at: "2026-11-19T05:01:15.000Z", image_url: null, kind: "article", video_id: null, summary: null },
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

// ---- pictures: publishers' own feeds ----------------------------------------------------------------------
const pubItem = (o: { media?: string; title?: string; link?: string; guid?: string } = {}) =>
  `<item><title><![CDATA[${o.title ?? "Acme Tools IPO opens for subscription on Monday"}]]></title><link><![CDATA[${o.link ?? "https://www.example-paper.test/markets/acme-ipo"}]]></link><guid>${o.guid ?? "article-1"}</guid><pubDate><![CDATA[Thu, 19 Nov 2026 10:31:15 +0530]]></pubDate>${o.media ?? '<media:content height="675" medium="image" url="https://img.example-paper.test/a.jpg" width="1200"/>'}</item>`;
const PAPER = { source: "Example Paper", source_url: "https://www.example-paper.test" };

test("a publisher's feed gives the article's own link, the publisher's name and its picture", () => {
  assert.deepEqual(parseFeed(feed(pubItem()), "ipo", NOW, PAPER), [
    { guid: "article-1", topic: "ipo", title: "Acme Tools IPO opens for subscription on Monday", source: "Example Paper", source_url: "https://www.example-paper.test", url: "https://www.example-paper.test/markets/acme-ipo", published_at: "2026-11-19T05:01:15.000Z", image_url: "https://img.example-paper.test/a.jpg", kind: "article", video_id: null, summary: null },
  ]);
});

test("a picture is read from media:content, media:thumbnail or an image enclosure, and only if it is https", () => {
  const img = (media: string) => parseFeed(feed(pubItem({ media })), "ipo", NOW, PAPER)[0].image_url;
  assert.equal(img('<enclosure type="image/jpeg" url="https://img.example-paper.test/b.jpg" length="0"/>'), "https://img.example-paper.test/b.jpg");
  assert.equal(img('<media:thumbnail url="https://img.example-paper.test/c.jpg"/>'), "https://img.example-paper.test/c.jpg");
  assert.equal(img('<media:content url="https://img.example-paper.test/d.jpg?w=1&amp;h=2"></media:content>'), "https://img.example-paper.test/d.jpg?w=1&h=2");
  assert.equal(img('<media:content medium="image" url="http://img.example-paper.test/plain.jpg"/>'), null);
  assert.equal(img('<enclosure type="audio/mpeg" url="https://img.example-paper.test/podcast.mp3"/>'), null);
  assert.equal(img('<media:content medium="video" url="https://img.example-paper.test/clip.mp4"/>'), null);
  assert.equal(img(""), null); // a headline without a picture is still a headline
});

test("a publisher's general feed is filtered to IPO headlines like any other", () => {
  const rows = parseFeed(feed(pubItem({ guid: "a", title: "Sensex ends 300 points higher on bank stocks" }), pubItem({ guid: "b", title: "Acme Pharma files DRHP with SEBI" })), "ipo", NOW, PAPER);
  assert.deepEqual(rows.map((r) => r.guid), ["b"]);
});

test("the publisher feeds are https and each names its publisher", () => {
  assert.ok(PUBLISHER_FEEDS.length >= 3);
  for (const f of PUBLISHER_FEEDS) {
    assert.match(f.url, /^https:\/\//);
    assert.match(f.source_url, /^https:\/\//);
    assert.ok(f.source.length > 2);
  }
});

test("a publisher's own summary is kept as plain text, cut at a word, and dropped when it says nothing new", () => {
  const withDesc = (d: string) => parseFeed(feed(pubItem({ media: `<description><![CDATA[${d}]]></description>` })), "ipo", NOW, PAPER)[0].summary;
  assert.equal(withDesc("Acme Tools will open its <b>Rs 500 crore</b> public issue on Monday. The price band is Rs 95-100 &amp; the lot is 150 shares."), "Acme Tools will open its Rs 500 crore public issue on Monday. The price band is Rs 95-100 & the lot is 150 shares.");
  assert.equal(withDesc("Acme Tools IPO opens for subscription on Monday"), null); // only repeats the headline
  assert.equal(withDesc("Too short"), null);
  assert.equal(itemSummary(null, "x"), null);
  const long = itemSummary(`${"word ".repeat(200)}`, "Headline")!;
  assert.ok(long.length <= SUMMARY_MAX + 1);
  assert.ok(long.endsWith("word…"));
  // Google News items carry no summary of their own: their description is only a link
  assert.equal(parseFeed(feed(item({})), "ipo", NOW)[0].summary, null);
});

test("a story is also placed under every sector its headline or summary names", () => {
  const cases: [string, string | null, string[]][] = [
    ["Acme Pharma files DRHP with SEBI for Rs 500 crore IPO", null, ["pharma"]],
    ["Solar module maker Beta Energy sets IPO price band", "The renewable energy firm also makes batteries.", ["energy"]],
    ["NBFC Gamma Finance IPO subscribed 4 times on day 2", null, ["financial"]],
    ["Delta Infra IPO: EPC firm to list on NSE Emerge", null, ["sme", "infrastructure"]],
    ["SaaS firm Epsilon gets SEBI nod for IPO", "The software company serves banks.", ["financial", "it"]],
    ["Zeta Textiles SME IPO opens Monday", null, ["sme", "textile"]],
    ["Eta Foods IPO allotment today", "The FMCG company sells packaged snacks.", ["agro", "fmcg"]],
    ["Theta Chemicals lists at 12% premium", null, ["chemicals"]],
    ["Iota Steel Forgings IPO opens", "The manufacturer supplies auto components.", ["manufacturing"]],
    ["Kappa Retail IPO: jewellery chain raises Rs 300 crore", null, ["retail"]],
    ["Mahanadi IPO Day 1: retail investors lead demand as issue subscribed 4%", null, []], // "retail investors" is not the retail sector
    ["Sensex IPO calendar for the week", null, []],
  ];
  for (const [title, summary, want] of cases) assert.deepEqual(topicsFor(title, summary), want, title);
});

test("every sector topic the app has can be reached by a keyword, and no unknown topic is produced", () => {
  const known = new Set(NEWS_TOPICS.map((t) => t.key));
  const produced = new Set(topicsFor("SME NSE Emerge manufacturing infrastructure pharma NBFC software retailer textile chemical agro solar FMCG", null));
  for (const key of produced) assert.ok(known.has(key), key);
  assert.deepEqual([...produced].sort(), [...known].filter((k) => k !== "ipo").sort());
});

test("sector copies keep the story as it is and only change the topic; the original stays first", () => {
  const [row] = parseFeed(feed(pubItem({ title: "Acme Pharma SME IPO opens for subscription on Monday" })), "ipo", NOW, PAPER);
  const all = withSectorCopies([row]);
  assert.deepEqual(all.map((r) => r.topic), ["ipo", "sme", "pharma"]);
  for (const r of all) assert.deepEqual({ ...r, topic: "ipo" }, row);
  assert.deepEqual(withSectorCopies([]), []);
});

// ---- videos: YouTube channel feeds ------------------------------------------------------------------------
const CH = { id: "UCabcdefghijklmnopqrstuv", name: "Example Channel", all: false };
const entry = (o: { id?: string; title?: string; date?: string } = {}) =>
  `<entry><id>yt:video:${o.id ?? "dQw4w9WgXcQ"}</id><yt:videoId>${o.id ?? "dQw4w9WgXcQ"}</yt:videoId><yt:channelId>${CH.id}</yt:channelId><title>${o.title ?? "Acme Tools IPO explained: business, financials and risks"}</title><published>${o.date ?? "2026-11-18T05:00:00+00:00"}</published><media:group><media:thumbnail url="https://i1.ytimg.com/vi/x/hqdefault.jpg"/></media:group></entry>`;
const atom = (...entries: string[]) => `<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015"><title>x</title>${entries.join("")}</feed>`;

test("a video becomes a row under the videos topic, with its watch link and YouTube's thumbnail", () => {
  assert.deepEqual(parseChannelFeed(atom(entry()), CH, NOW), [
    { guid: "yt:dQw4w9WgXcQ", topic: VIDEO_TOPIC, title: "Acme Tools IPO explained: business, financials and risks", source: "Example Channel", source_url: "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", published_at: "2026-11-18T05:00:00.000Z", image_url: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg", kind: "video", video_id: "dQw4w9WgXcQ", summary: null },
  ]);
});

test("a channel shows only its IPO videos unless it is marked to show all; old, future and broken entries are left out", () => {
  const xml = atom(entry({ id: "aaaaaaaaaaa", title: "Budget 2027: what changed for salaried taxpayers" }), entry({ id: "bbbbbbbbbbb" }), entry({ id: "bbbbbbbbbbb" }), entry({ id: "ccccccccccc", date: "2026-10-01T05:00:00+00:00" }), entry({ id: "ddddddddddd", date: "2026-11-25T05:00:00+00:00" }), entry({ id: "bad id!" }), entry({ id: "eeeeeeeeeee", title: "IPO" }));
  assert.deepEqual(parseChannelFeed(xml, CH, NOW).map((r) => r.video_id), ["bbbbbbbbbbb"]);
  assert.deepEqual(parseChannelFeed(xml, { ...CH, all: true }, NOW).map((r) => r.video_id).sort(), ["aaaaaaaaaaa", "bbbbbbbbbbb"]);
  assert.deepEqual(parseChannelFeed("<html>blocked</html>", CH, NOW), []);
});

test("the channel list is read from the setting, and anything that is not a channel id is dropped", () => {
  assert.deepEqual(readChannels({ enabled: true, youtube_channels: [{ id: CH.id, name: " Example Channel ", all: true }, { id: CH.id, name: "again" }, { id: "not-a-channel", name: "x" }, { id: "UCabcdefghijklmnopqrstuw" }, null, "x"] }), [{ id: CH.id, name: "Example Channel", all: true }]);
  for (const junk of [null, undefined, {}, { youtube_channels: "UC" }, { youtube_channels: {} }]) assert.deepEqual(readChannels(junk), []);
  assert.equal(channelFeedUrl(CH), "https://www.youtube.com/feeds/videos.xml?channel_id=UCabcdefghijklmnopqrstuv");
});

const media = readFileSync(new URL("../migrations/20261119000400_news_media.sql", import.meta.url), "utf8").split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");

test("the picture and video columns are added without touching existing headlines, and the channel list starts empty", () => {
  assert.match(media, /add column if not exists image_url text check \(image_url ~ '\^https:\/\/' and char_length\(image_url\) <= 600\)/);
  assert.match(media, /add column if not exists kind text not null default 'article' check \(kind in \('article', 'video'\)\)/);
  assert.match(media, /add column if not exists video_id text check \(video_id ~ '\^\[A-Za-z0-9_-\]\{11\}\$'\)/);
  assert.match(media, /check \(\(kind = 'video'\) = \(video_id is not null\)\)/);
  assert.match(media, /set value = value \|\| '\{"youtube_channels": \[\]\}'::jsonb\s+where key = 'news' and not \(value \? 'youtube_channels'\)/);
  assert.doesNotMatch(media, /drop (table|column)|delete from|grant |create policy/i);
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
  const hourly = readFileSync(new URL("../migrations/20261119000600_news_hourly.sql", import.meta.url), "utf8");
  assert.match(hourly, /cron\.unschedule\('ipobell-sync-news'\)/);
  assert.match(hourly, /cron\.schedule\(\s*'ipobell-sync-news',\s*'35 \* \* \* \*'/); // later made hourly
  assert.doesNotMatch(hourly.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n"), /alter table|create table|drop table|delete from/i);
  assert.match(code, /private\.invoke_edge_function\('sync-news'/);
});

test("the function is for trusted callers, can be switched off, writes nothing on a dry run and removes old headlines", () => {
  assert.match(fn, /if \(!isTrustedCaller\(req\)\) return error\("Unauthorized", 401\)/);
  assert.match(fn, /enabled === false && !body\.dry/);
  assert.match(fn, /rows\.length && !body\.dry/);
  assert.match(fn, /onConflict: "guid,topic", ignoreDuplicates: !refresh/);
  assert.doesNotMatch(fn, /hidden\s*:/); // the function never writes the hidden flag, so a hidden headline stays hidden
  assert.match(fn, /\.delete\(\)\.lt\("published_at", keepSince\(now\)\)/);
  assert.match(fn, /AbortSignal\.timeout/);
});
