import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { cleanIssueId, ISSUE_ID_DRIVERS, issueIdError, issueIdProblem, needsIssueId } from "../src/lib/registrar-issue.ts";

test("only registrars that use a stored issue id show the field", () => {
  assert.equal(needsIssueId("kfintech"), true);
  assert.equal(needsIssueId("KFintech"), true);
  for (const d of ["mufg", "bigshare", "maashitla", "", null, undefined]) assert.equal(needsIssueId(d), false);
  const server = readFileSync(new URL("../../supabase/functions/_shared/registrars.ts", import.meta.url), "utf8");
  const list = /export const SWITCHED_DRIVERS = new Set\(\[([^\]]+)\]\)/.exec(server)?.[1] ?? "";
  assert.deepEqual([...list.matchAll(/"([a-z]+)"/g)].map((m) => m[1]), [...ISSUE_ID_DRIVERS]);
});

test("an issue id is letters, digits, hyphens and underscores, up to 40", () => {
  assert.equal(cleanIssueId(" 78061126051 "), "78061126051");
  assert.equal(cleanIssueId("ABC_12-x"), "ABC_12-x");
  for (const bad of ["", "   ", "12 34", "12/34", "12?x=1", "x".repeat(41), "१२३"]) assert.equal(cleanIssueId(bad), null, bad);
  assert.equal(issueIdProblem(""), "Enter the issue ID.");
  assert.match(issueIdProblem("12 34") ?? "", /only letters, digits/);
  assert.equal(issueIdProblem("78061126051"), null);
});

test("the same rule is used by the database and the server function", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261117000200_family_allotment_tracker.sql", import.meta.url), "utf8");
  assert.ok(sql.includes("check (client_id ~ '^[A-Za-z0-9_-]{1,40}$')"));
  const server = readFileSync(new URL("../../supabase/functions/_shared/registrars.ts", import.meta.url), "utf8");
  assert.ok(server.includes("/^[A-Za-z0-9_-]{1,40}$/.test(v)"));
});

test("only admins may edit issue ids, and the app roles get nothing else", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261117000500_kfintech_stored_issue_id.sql", import.meta.url), "utf8");
  for (const action of ["select", "insert", "update", "delete"]) assert.match(sql, new RegExp(`for ${action} to authenticated[^;]*public\\.is_admin\\(\\)`));
  assert.doesNotMatch(sql, /to anon/);
});

test("errors are turned into sentences", () => {
  assert.match(issueIdError('relation "public.registrar_issue_refs" does not exist'), /not set up/);
  assert.match(issueIdError("new row violates row-level security policy"), /Only admins/);
  assert.match(issueIdError("anything"), /Couldn't save/);
});
