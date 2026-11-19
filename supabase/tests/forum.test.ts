// The discussion forum (migration 20261119000300). Its rules are exercised against a real Postgres with
// supabase/scripts/local-test-db; these tests guard the parts that protect people and that other code depends on.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const dir = new URL("../migrations/", import.meta.url);
const sql = readFileSync(new URL("20261119000300_forum.sql", dir), "utf8");
const code = sql.split("\n").filter((l) => !l.trim().startsWith("--")).map((l) => l.replace(/\s+--.*$/, "")).join("\n");
const comments = readFileSync(new URL("20261117000900_ipo_comments.sql", dir), "utf8");
const fn = (name: string) => {
  const m = new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\n\\$\\$;`).exec(code);
  assert.ok(m, name);
  return m[0];
};

test("app users cannot touch the tables: reading and writing go through the functions", () => {
  assert.match(code, /revoke all on public\.forum_topics, public\.forum_replies, public\.forum_reports from anon, authenticated/);
  for (const t of ["forum_topics", "forum_replies", "forum_reports"]) assert.match(code, new RegExp(`alter table public\\.${t} enable row level security`));
  const policies = [...code.matchAll(/create policy "[^"]+" on public\.forum_\w+ for \w+ to authenticated using \(([^)]+\(\))\)/g)].map((m) => m[1]);
  assert.equal(policies.length, 7);
  assert.ok(policies.every((p) => p === "public.is_admin()"));
  assert.doesNotMatch(code, /to anon/);
});

test("an admin can hide and put back but never rewrite a post", () => {
  assert.match(code, /grant update \(status, hidden_reason\) on public\.forum_topics, public\.forum_replies to authenticated/);
  assert.doesNotMatch(code, /grant (insert|all|update on)/);
});

test("no function hands out another person's account id", () => {
  for (const name of ["list_forum_topics", "get_forum_topic", "list_forum_replies", "add_forum_reply"]) {
    const returns = /returns table \(([^)]*)\)/.exec(fn(name))![1];
    assert.doesNotMatch(returns, /user_id|email|phone/);
    assert.match(returns, /mine boolean/);
  }
});

test("every function is closed to signed-out visitors and pins its search path", () => {
  const names = ["list_forum_topics", "get_forum_topic", "list_forum_replies", "add_forum_topic", "add_forum_reply", "delete_forum_post", "report_forum_post"];
  for (const name of names) {
    assert.match(fn(name), /security definer set search_path = ''/);
    assert.match(code, new RegExp(`revoke execute on function public\\.${name}\\([^)]*\\) from public, anon;\\s*grant execute on function public\\.${name}\\([^)]*\\) to authenticated;`));
  }
  assert.equal([...code.matchAll(/create or replace function public\./g)].length, names.length);
});

test("writing needs a full account; a hidden post is shown only to its writer", () => {
  for (const name of ["add_forum_topic", "add_forum_reply", "report_forum_post"]) assert.match(fn(name), /v_uid uuid := private\.require_full_account\(\)/);
  assert.match(fn("list_forum_topics"), /t\.status = 'visible' or t\.user_id = \(select auth\.uid\(\)\)/);
  assert.match(fn("list_forum_replies"), /r\.status = 'visible' or r\.user_id = \(select auth\.uid\(\)\)/);
  assert.match(fn("add_forum_reply"), /t\.id = p_topic_id and t\.status = 'visible'/); // no replies to a hidden topic
});

test("links and phone numbers are refused by the same rule as IPO comments", () => {
  const rule = (s: string) => /~\* '(\(https\?[^']+)' or \w+ ~ '([^']+)'/.exec(s);
  const forum = rule(code);
  const ipo = rule(comments);
  assert.ok(forum && ipo);
  assert.deepEqual([forum[1], forum[2]], [ipo[1], ipo[2]]);
  assert.equal([...fn("add_forum_topic").matchAll(/perform private\.forum_refuse_links/g)].length, 2); // title and body
  assert.match(fn("add_forum_reply"), /perform private\.forum_refuse_links\(v_body\)/);
});

test("posting is rate limited, and three reports hide a post unless the team put it back", () => {
  assert.match(fn("add_forum_topic"), /if v_recent >= 1 then raise exception 'COMMENT_RATE_LIMIT'/);
  assert.match(fn("add_forum_topic"), /if v_day >= 5 then raise exception 'COMMENT_RATE_LIMIT'/);
  assert.match(fn("add_forum_reply"), /if v_recent >= 5 then raise exception 'COMMENT_RATE_LIMIT'/);
  assert.match(fn("add_forum_reply"), /if v_day >= 40 then raise exception 'COMMENT_RATE_LIMIT'/);
  const report = fn("report_forum_post");
  assert.match(report, /if v_owner = v_uid then raise exception 'OWN_COMMENT'/);
  assert.match(report, /if v_reports >= 3 then/);
  assert.equal([...report.matchAll(/hidden_reason is distinct from 'admin'/g)].length, 2);
});

test("a person deletes only their own post", () => {
  const del = fn("delete_forum_post");
  assert.match(del, /delete from public\.forum_topics t where t\.id = p_post_id and t\.user_id = \(select auth\.uid\(\)\)/);
  assert.match(del, /delete from public\.forum_replies r where r\.id = p_post_id and r\.user_id = \(select auth\.uid\(\)\)/);
});

test("posts and reports go with the account, replies with their topic, reports with their post", () => {
  assert.equal([...code.matchAll(/user_id\s+uuid not null references auth\.users \(id\) on delete cascade/g)].length, 3);
  assert.match(code, /topic_id\s+uuid not null references public\.forum_topics \(id\) on delete cascade/);
  assert.match(code, /create trigger forum_topics_drop_reports after delete on public\.forum_topics/);
  assert.match(code, /create trigger forum_replies_drop_reports after delete on public\.forum_replies/);
});

test("adds tables and functions only: nothing existing is altered", () => {
  assert.doesNotMatch(code, /drop table|alter table public\.(?!forum_)|create or replace view/i);
  const made = [...code.matchAll(/create or replace function (public|private)\.(\w+)/g)].map((m) => m[2]);
  assert.ok(made.every((n) => n.includes("forum")), made.join(","));
});
