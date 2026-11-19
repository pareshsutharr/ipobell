// The admin Forum page: reading topics and replies, the three tabs, and that labels match the database.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { FORUM_CATEGORY_LABEL, forumError, inForumTab, mergePosts, readPost } from "../src/lib/forum.ts";

const topicRow = { id: "t1", category: "sme", title: "How is the SME lot size decided?", body: "Asking before I apply.", author_name: "Asha Patel", status: "visible", hidden_reason: null, created_at: "2026-11-19T05:00:00Z" };
const replyRow = { id: "r1", body: "Sure shot tips in my group", author_name: "Spammer", status: "hidden", hidden_reason: "reports", created_at: "2026-11-19T06:00:00Z", topic: { title: "How is the SME lot size decided?", category: "sme" } };
const reports = [{ post_kind: "reply", post_id: "r1", reason: "tips" }, { post_kind: "reply", post_id: "r1", reason: "tips" }, { post_kind: "reply", post_id: "r1", reason: "spam" }, { post_kind: "topic", post_id: "r1", reason: "abuse" }];

test("reads a topic and a reply, and counts only the reports made on that post", () => {
  const t = readPost("topic", topicRow, reports);
  assert.deepEqual({ kind: t.kind, title: t.topicTitle, category: t.category, status: t.status, reportCount: t.reportCount }, { kind: "topic", title: "How is the SME lot size decided?", category: "SME IPOs", status: "visible", reportCount: 0 });
  const r = readPost("reply", replyRow, reports);
  assert.equal(r.topicTitle, "How is the SME lot size decided?");
  assert.equal(r.category, "SME IPOs");
  assert.equal(r.hiddenReason, "reports");
  assert.equal(r.reportCount, 3); // the report on a topic with the same id is not this reply's
  assert.deepEqual(r.reports, [{ reason: "Paid tips or a group invite", count: 2 }, { reason: "Spam or advertising", count: 1 }]);
});

test("junk rows do not throw", () => {
  const p = readPost("reply", {}, []);
  assert.deepEqual({ topicTitle: p.topicTitle, category: p.category, authorName: p.authorName, status: p.status, hiddenReason: p.hiddenReason }, { topicTitle: "Topic", category: "General", authorName: "App user", status: "visible", hiddenReason: null });
});

test("the tabs: needs a look, all, hidden", () => {
  const clean = readPost("topic", topicRow, []);
  const reported = readPost("topic", topicRow, [{ post_kind: "topic", post_id: "t1", reason: "spam" }]);
  const byReports = readPost("reply", replyRow, reports);
  const byTeam = readPost("reply", { ...replyRow, hidden_reason: "admin" }, reports);
  const putBack = readPost("reply", { ...replyRow, status: "visible", hidden_reason: "admin" }, reports);
  assert.deepEqual([clean, reported, byReports, byTeam, putBack].map((p) => inForumTab(p, "attention")), [false, true, true, false, false]);
  assert.deepEqual([clean, reported, byReports, byTeam, putBack].map((p) => inForumTab(p, "hidden")), [false, false, true, true, false]);
  assert.ok([clean, reported, byReports, byTeam, putBack].every((p) => inForumTab(p, "all")));
});

test("topics and replies are shown together, newest first", () => {
  const merged = mergePosts([readPost("topic", topicRow, [])], [readPost("reply", replyRow, [])]);
  assert.deepEqual(merged.map((p) => p.kind), ["reply", "topic"]);
});

test("category labels cover exactly the categories the database allows", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261119000300_forum.sql", import.meta.url), "utf8");
  const inDb = /category\s+text not null check \(category in \(([^)]+)\)\)/.exec(sql)![1].replace(/'/g, "").split(",").map((s) => s.trim());
  assert.deepEqual(Object.keys(FORUM_CATEGORY_LABEL), inDb);
});

test("the page can hide, put back and delete, and nothing else", () => {
  const actions = readFileSync(new URL("../src/components/forum/PostActions.tsx", import.meta.url), "utf8");
  assert.match(actions, /\.update\(\{ status: what === "hide" \? "hidden" : "visible", hidden_reason: "admin" \}\)/);
  assert.doesNotMatch(actions, /body:|title:|author_name:/);
  assert.match(forumError("relation public.forum_topics does not exist"), /not set up on the server yet/);
  assert.match(forumError("permission denied for table forum_replies"), /not set up|Only admins/);
});
