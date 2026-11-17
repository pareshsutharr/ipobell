import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { commentsError, inTab, readComment, REPORT_REASON_LABEL } from "../src/lib/comments.ts";

const row = (over: Record<string, unknown> = {}) => ({ id: "c1", ipo_id: "i1", body: "Good order book", author_name: "Asha Patel", status: "visible", hidden_reason: null, created_at: "2026-11-17T10:00:00Z", ipo: { name: "Alpha Tools Ltd", display_name: "Alpha Tools" }, ...over });

test("a comment row with its reports grouped by reason", () => {
  const c = readComment(row(), [{ comment_id: "c1", reason: "tips" }, { comment_id: "c1", reason: "tips" }, { comment_id: "c1", reason: "spam" }, { comment_id: "other", reason: "abuse" }]);
  assert.equal(c.ipoName, "Alpha Tools");
  assert.equal(c.reportCount, 3);
  assert.deepEqual(c.reports, [{ reason: "Paid tips or a group invite", count: 2 }, { reason: "Spam or advertising", count: 1 }]);
  assert.equal(readComment(row({ ipo: null, author_name: null }), []).ipoName, "IPO");
  assert.equal(readComment(row({ author_name: "" }), []).authorName, "App user");
});

test("'needs a look' holds what reports hid and what is reported, not what the team already decided", () => {
  const hiddenByReports = readComment(row({ status: "hidden", hidden_reason: "reports" }), []);
  const reported = readComment(row(), [{ comment_id: "c1", reason: "spam" }]);
  const putBack = readComment(row({ hidden_reason: "admin" }), [{ comment_id: "c1", reason: "spam" }]);
  const hiddenByTeam = readComment(row({ status: "hidden", hidden_reason: "admin" }), []);
  const clean = readComment(row(), []);
  assert.deepEqual([hiddenByReports, reported, putBack, hiddenByTeam, clean].map((c) => inTab(c, "attention")), [true, true, false, false, false]);
  assert.deepEqual([hiddenByReports, reported, putBack, hiddenByTeam, clean].map((c) => inTab(c, "hidden")), [true, false, false, true, false]);
  assert.ok([hiddenByReports, clean].every((c) => inTab(c, "all")));
});

test("report reasons are the ones the app offers and the database accepts", () => {
  const app = readFileSync(new URL("../../app/src/features/comments/comments.ts", import.meta.url), "utf8");
  const block = /export const REPORT_REASONS = \[([\s\S]*?)\] as const;/.exec(app)?.[1] ?? "";
  const fromApp = Object.fromEntries([...block.matchAll(/value: "([a-z]+)", label: "([^"]+)"/g)].map((m) => [m[1], m[2]]));
  assert.deepEqual(REPORT_REASON_LABEL, fromApp);
  const sql = readFileSync(new URL("../../supabase/migrations/20261117000900_ipo_comments.sql", import.meta.url), "utf8");
  const inSql = /reason\s+text not null check \(reason in \(([^)]+)\)\)/.exec(sql)?.[1] ?? "";
  assert.deepEqual([...inSql.matchAll(/'([a-z]+)'/g)].map((m) => m[1]).sort(), Object.keys(fromApp).sort());
});

test("admins can hide, put back and delete, but never edit the text", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261117000900_ipo_comments.sql", import.meta.url), "utf8");
  assert.ok(sql.includes("grant update (status, hidden_reason) on public.ipo_comments to authenticated;"));
  assert.doesNotMatch(sql, /grant (insert|all)[^;]*on public\.ipo_comments to authenticated/);
  const actions = readFileSync(new URL("../src/components/comments/CommentActions.tsx", import.meta.url), "utf8");
  assert.ok(actions.includes('hidden_reason: "admin"'));
  assert.doesNotMatch(actions, /body:/);
  assert.match(commentsError('relation "public.ipo_comments" does not exist'), /not set up/);
  assert.ok(readFileSync(new URL("../src/components/Sidebar.tsx", import.meta.url), "utf8").includes('href: "/comments"'));
});
