// node --test supabase/tests/issue-import.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MAX_ISSUES, parseIssueList, planImport } from "../functions/_shared/issue-import.ts";

const LIST = [
  { id: "78061126051", name: "Jio Platforms Limited" },
  { id: "11110000001", name: "HGS (India) Limited" },
  { id: "11110000002", name: "Maxwell Engineering Solutions Ltd - SME IPO" },
  { id: "11110000003", name: "Alpha Tools Limited" },
  { id: "11110000004", name: "Alpha Tools Ltd - IPO" },
  { id: "11110000005", name: "Old Company Limited" },
];
const ipo = (id: string, name: string, storedId: string | null = null) => ({ id, name, storedId });

test("the list: only usable entries are kept", () => {
  assert.deepEqual(parseIssueList([{ id: " 123 ", name: "  A   B  " }, { id: 456, name: "C" }]), [{ id: "123", name: "A B" }, { id: "456", name: "C" }]);
  assert.deepEqual(parseIssueList([{ id: "1 2", name: "x" }, { id: "1", name: "" }, { id: "", name: "x" }, null, "x", { id: "9", name: "y".repeat(201) }, { id: 1.5, name: "z" }]), []);
  assert.deepEqual(parseIssueList([{ id: "1", name: "A" }, { id: "1", name: "a" }]), [{ id: "1", name: "A" }]);
  assert.equal(parseIssueList("x"), null);
  assert.equal(parseIssueList({ issues: [] }), null);
  assert.equal(parseIssueList(Array.from({ length: MAX_ISSUES + 1 }, (_, i) => ({ id: String(i), name: "n" }))), null);
});

test("a clear match is stored; what is already stored with the same id is left alone", () => {
  const plan = planImport(LIST, [ipo("a", "Jio Platforms", "78061126051"), ipo("b", "HGS (India)"), ipo("c", "Maxwell Engineering Solutions")]);
  assert.deepEqual(plan.store.map((s) => [s.ipoName, s.issue.id]), [["HGS (India)", "11110000001"], ["Maxwell Engineering Solutions", "11110000002"]]);
  assert.deepEqual(plan.unchanged.map((u) => u.ipoName), ["Jio Platforms"]);
  assert.deepEqual([plan.conflicts, plan.unclear, plan.notListed], [[], [], []]);
});

test("an id the team entered is never overwritten", () => {
  const plan = planImport(LIST, [ipo("a", "Jio Platforms", "99999999999")]);
  assert.deepEqual(plan.store, []);
  assert.deepEqual(plan.conflicts, [{ ipoId: "a", ipoName: "Jio Platforms", storedId: "99999999999", listedId: "78061126051" }]);
});

test("look-alike entries are not guessed; an IPO not on the list waits", () => {
  const plan = planImport(LIST, [ipo("a", "Alpha Tools"), ipo("b", "Zeta Power")]);
  assert.deepEqual(plan.store, []);
  assert.deepEqual(plan.unclear.map((u) => u.ipoName), ["Alpha Tools"]);
  assert.deepEqual(plan.notListed.map((n) => n.ipoName), ["Zeta Power"]);
  assert.deepEqual(planImport([], [ipo("a", "Jio Platforms")]).notListed.map((n) => n.ipoName), ["Jio Platforms"]);
});

test("two of our IPOs are never given the same id, nor an id another IPO already has", () => {
  const twins = planImport([{ id: "5", name: "Beta Foods Limited" }], [ipo("a", "Beta Foods"), ipo("b", "Beta Foods Ltd")]);
  assert.deepEqual(twins.store, []);
  assert.deepEqual(twins.unclear.map((u) => u.ipoId), ["a", "b"]);
  const taken = planImport([{ id: "5", name: "Beta Foods Limited" }, { id: "6", name: "Gamma Chem Limited" }], [ipo("a", "Beta Foods"), ipo("b", "Gamma Chem", "5")]);
  assert.deepEqual(taken.store, []);
  assert.deepEqual(taken.unclear.map((u) => u.ipoName), ["Beta Foods"]);
});

test("the function needs its key, takes only registrars that use stored ids, and fetches nothing from a registrar", () => {
  const src = readFileSync(new URL("../functions/import-registrar-issues/index.ts", import.meta.url), "utf8");
  assert.ok(src.includes('envOptional("REGISTRAR_IMPORT_KEY")'));
  assert.ok(src.includes('return error("Unauthorized", 401)'));
  assert.ok(src.includes("SWITCHED_DRIVERS.has(driver)"));
  assert.doesNotMatch(src, /\bfetch\(/);
  assert.doesNotMatch(src, /upsert\(/); // insert only: a stored id is never replaced
  assert.doesNotMatch(src, /user_pans|decrypt_pan/); // no PAN is read here
  const toml = readFileSync(new URL("../config.toml", import.meta.url), "utf8");
  assert.match(toml, /\[functions\.import-registrar-issues\]\r?\nverify_jwt = false/);
});
