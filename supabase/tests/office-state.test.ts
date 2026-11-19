// The state of an IPO read from its registered office address (migration 20261117001000).
// The function itself is exercised against a real Postgres with supabase/scripts/local-test-db; these tests guard
// the parts of the migration that other code depends on.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const dir = new URL("../migrations/", import.meta.url);
const sql = readFileSync(new URL("20261117001000_office_state.sql", dir), "utf8");
const before = readFileSync(new URL("20261114000700_ipo_directory.sql", dir), "utf8");
const columns = (s: string) => /create or replace view public\.ipo_directory[\s\S]*?select([\s\S]*?)from public\.ipos i/.exec(s)![1].split(",").map((c) => c.trim().replace(/\s+/g, " "));

test("the directory view keeps every earlier column in the same order, and only adds one at the end", () => {
  const tail = /,\s+case when d\.state is not null then 'team' when i\.office_state is not null then 'address' end as state_source\s+from public\.ipos i/;
  assert.match(sql, tail);
  const same = sql.replace("coalesce(d.state, i.office_state) as state", "d.state").replace(tail, "\nfrom public.ipos i");
  assert.deepEqual(columns(same), columns(before));
  assert.match(sql, /coalesce\(d\.state, i\.office_state\) as state, d\.sector, d\.industry, d\.listing_platform,\s+case when d\.state is not null then 'team' when i\.office_state is not null then 'address' end as state_source/);
});

test("a state entered by the team wins over the address", () => {
  assert.ok(sql.indexOf("coalesce(d.state, i.office_state)") > 0);
  assert.ok(!sql.includes("coalesce(i.office_state, d.state)"));
});

test("the state follows the address by itself: a stored generated column, no trigger, no update of existing rows", () => {
  assert.match(sql, /add column if not exists office_state text generated always as \(private\.state_from_address\(company_contact ->> 'address'\)\) stored/);
  assert.doesNotMatch(sql, /create trigger/i);
  assert.doesNotMatch(sql, /^\s*update public\./im);
  assert.match(sql, /language plpgsql\s+immutable/);
});

test("every state name the function can return is one the admin panel and the map know", () => {
  const admin = readFileSync(new URL("../../admin/src/lib/ipo-admin-data.ts", import.meta.url), "utf8");
  const known = new Set([...(/export const INDIAN_STATES = \[([\s\S]*?)\] as const;/.exec(admin)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]));
  assert.equal(known.size, 36);
  const list = /names constant text\[\] := array\[([\s\S]*?)\];/.exec(sql)![1];
  const pairs = [...list.matchAll(/'([^']+)',\s*'([^']+)'/g)];
  assert.equal(pairs.length, 36);
  for (const [, name] of pairs) assert.ok(known.has(name), name);
  for (const [, name] of sql.slice(sql.indexOf("return case"), sql.indexOf("comment on function")).matchAll(/then '([^']+)'/g)) assert.ok(known.has(name), name);
});

test("PIN ranges shared by two states give no answer, and the function is not callable by app users", () => {
  for (const shared of ["when p3 in (244, 247) then null", "when p3 in (362, 396) then null", "when p3 in (605, 607, 609) then null"]) assert.ok(sql.includes(shared), shared);
  assert.match(sql, /revoke execute on function private\.state_from_address\(text\) from public, anon, authenticated/);
  assert.match(sql, /grant select on public\.ipo_directory to anon, authenticated/);
});

// ---- sector from the company description (migration 20261117001100)
const sec = readFileSync(new URL("20261117001100_feed_sector.sql", dir), "utf8");

test("sector: every seeded sector is one of the admin panel's twelve, one row per IPO slug", () => {
  const admin = readFileSync(new URL("../../admin/src/lib/ipo-admin-data.ts", import.meta.url), "utf8");
  const known = new Set([...(/export const SECTORS = \[([\s\S]*?)\] as const;/.exec(admin)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]));
  assert.equal(known.size, 12);
  const rows = [...sec.matchAll(/^\s+\('([a-z0-9-]+)', '([^']+)'\),?$/gm)];
  assert.ok(rows.length >= 400, String(rows.length));
  assert.equal(new Set(rows.map((r) => r[1])).size, rows.length);
  for (const [, , sector] of rows) assert.ok(known.has(sector), sector);
  const check = /check \(sector in \(([^)]*)\)\)/.exec(sec)![1];
  assert.deepEqual(new Set([...check.matchAll(/'([^']+)'/g)].map((m) => m[1])), known);
});

test("sector: the team's sector wins, earlier view columns keep their order, and app users can only read", () => {
  assert.ok(sec.includes("coalesce(d.sector, f.sector) as sector"));
  const tail = /,\s+case when d\.state is not null[^\n]*\n\s+case when d\.sector is not null then 'team' when f\.sector is not null then 'description' end as sector_source\s+from public\.ipos i/;
  assert.match(sec, tail);
  const same = sec.replace("coalesce(d.state, i.office_state) as state, coalesce(d.sector, f.sector) as sector", "d.state, d.sector").replace(tail, "\nfrom public.ipos i");
  assert.deepEqual(columns(same), columns(before));
  assert.match(sec, /revoke all on public\.ipo_feed_sector from public, anon, authenticated;\s+grant select on public\.ipo_feed_sector to anon, authenticated;/);
  assert.match(sec, /enable row level security/);
  assert.doesNotMatch(sec, /for (insert|update|delete|all) to/);
  assert.match(sec, /on conflict \(ipo_id\) do nothing/);
});

test("the server role that writes IPOs may call the function the state column is filled in by", () => {
  // Without this every write to public.ipos by the sync fails with "permission denied for function
  // state_from_address", which stopped the IPO data sync from 17 to 19 Nov 2026.
  const fix = readFileSync(new URL("20261119000800_fix_sync_office_state.sql", dir), "utf8").split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
  assert.match(fix, /grant execute on function private\.state_from_address\(text\) to service_role;/);
  assert.doesNotMatch(fix, /to (anon|authenticated|public)/);
  assert.equal(fix.trim().split(";").filter((s) => s.trim()).length, 1); // one statement, nothing else changed
});
