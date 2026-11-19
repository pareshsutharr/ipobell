// The admin News page: reading headline rows, the two tabs, and that topic labels match the server's list.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { inNewsTab, NEWS_TOPIC_LABEL, newsError, readNews } from "../src/lib/news.ts";

test("reads a row and names its topic", () => {
  assert.deepEqual(readNews({ id: "7", topic: "pharma", title: "Acme Pharma files DRHP", source: "Mint", url: "https://news.google.com/a", published_at: "2026-11-19T05:00:00Z", hidden: false }), {
    id: 7, topic: "pharma", topicLabel: "Pharma / Healthcare", title: "Acme Pharma files DRHP", source: "Mint", url: "https://news.google.com/a", publishedAt: "2026-11-19T05:00:00Z", hidden: false,
  });
});

test("a link that is not https is shown as plain text, and junk does not throw", () => {
  assert.equal(readNews({ id: 1, url: "javascript:alert(1)" }).url, null);
  assert.equal(readNews({ id: 1, url: "http://plain.test" }).url, null);
  const empty = readNews({});
  assert.equal(empty.title, "");
  assert.equal(empty.hidden, false);
  assert.equal(empty.publishedAt, null);
  assert.equal(readNews({ topic: "newtopic" }).topicLabel, "newtopic");
});

test("a headline is in exactly one tab", () => {
  const shown = readNews({ id: 1, hidden: false });
  const hidden = readNews({ id: 2, hidden: true });
  assert.deepEqual([inNewsTab(shown, "visible"), inNewsTab(shown, "hidden")], [true, false]);
  assert.deepEqual([inNewsTab(hidden, "visible"), inNewsTab(hidden, "hidden")], [false, true]);
});

test("topic labels are the ones the server reads feeds for", () => {
  const server = readFileSync(new URL("../../supabase/functions/_shared/news.ts", import.meta.url), "utf8");
  const pairs = Object.fromEntries([...server.matchAll(/\{ key: "([a-z]+)", label: "([^"]+)", query:/g)].map((m) => [m[1], m[2]]));
  assert.deepEqual(NEWS_TOPIC_LABEL, pairs);
});

test("database errors are put in plain words", () => {
  assert.match(newsError("Could not find the table 'public.news_items' in the schema cache"), /not in the database yet/);
  assert.match(newsError("permission denied for table news_items"), /do not have permission/);
  assert.equal(newsError("something else"), "something else");
});

test("the page changes only the hidden flag and opens links safely", () => {
  const actions = readFileSync(new URL("../src/components/news/NewsActions.tsx", import.meta.url), "utf8");
  assert.match(actions, /\.update\(\{ hidden: !hidden \}\)\.eq\("id", id\)/);
  assert.doesNotMatch(actions, /\.delete\(|title:|url:/);
  const page = readFileSync(new URL("../src/app/(dashboard)/news/page.tsx", import.meta.url), "utf8");
  assert.match(page, /target="_blank" rel="noopener noreferrer"/);
});
