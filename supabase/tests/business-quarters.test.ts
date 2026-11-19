// The financial tracker's table (migration 20261119000100). Its rules are exercised against a real Postgres
// with supabase/scripts/local-test-db; these tests guard the parts other code and the privacy text depend on.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const dir = new URL("../migrations/", import.meta.url);
const sql = readFileSync(new URL("20261119000100_business_quarters.sql", dir), "utf8");
const code = sql.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");

test("one row per user per quarter, removed with the account", () => {
  assert.match(code, /user_id\s+uuid not null references auth\.users \(id\) on delete cascade/);
  assert.match(code, /primary key \(user_id, fy, quarter\)/);
});

test("a user reads and writes only their own rows, and signed-out visitors get nothing", () => {
  assert.match(code, /alter table public\.business_quarters enable row level security/);
  assert.match(code, /for all to authenticated\s+using \(user_id = \(select auth\.uid\(\)\)\) with check \(user_id = \(select auth\.uid\(\)\)\)/);
  assert.match(code, /revoke all on public\.business_quarters from anon, authenticated/);
  assert.match(code, /grant select, insert, update, delete on public\.business_quarters to authenticated/);
  assert.doesNotMatch(code, /to anon/);
  assert.equal([...code.matchAll(/create policy/g)].length, 1);
});

test("the admin panel is given no way to read the figures", () => {
  assert.doesNotMatch(code, /is_admin|admin_users|security definer/i);
  for (const f of readdirSync(dir)) {
    if (f.startsWith("20261119000100")) continue;
    assert.ok(!readFileSync(new URL(f, dir), "utf8").includes("business_quarters"), f);
  }
});

test("adds a table only: nothing existing is altered, dropped or rewritten", () => {
  assert.doesNotMatch(code, /drop table|alter table public\.(?!business_quarters)|^\s*(update|delete from|insert into) /im);
  assert.doesNotMatch(code, /create or replace (function|view)/i);
});

test("amounts are bounded and a quarter is 1 to 4", () => {
  assert.match(code, /quarter\s+smallint not null check \(quarter between 1 and 4\)/);
  assert.match(code, /revenue\s+numeric\(12, 2\) not null check \(revenue >= 0 and revenue <= 100000\)/);
  assert.match(code, /pat\s+numeric\(12, 2\) not null check \(pat between -100000 and 100000\)/);
  assert.match(code, /debt\s+numeric\(12, 2\) check \(debt >= 0 and debt <= 100000\)/);
});

test("can be run twice", () => {
  assert.match(code, /create table if not exists public\.business_quarters/);
  assert.match(code, /drop trigger if exists business_quarters_set_updated_at/);
  assert.match(code, /drop policy if exists "business quarters: own"/);
});
