// node --test supabase/tests/allotment-flow.test.ts
// The allotment checker's rules and steps, with a made-up database and made-up registrar answers.
// PANs here are not real (the 0000 serial is never issued).
import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, MAX_PANS_PER_CHECK, messageFor, outcomeOf, parseCheckRequest, pushText, savedDecision, storedNote, userStatus } from "../functions/_shared/allotment.ts";
import { type AppRow, type Deps, type DueRow, familyCheck, type FamilyResult, type Gate, type IpoRow, type PanRow, processRow, type PushItem } from "../functions/_shared/allotment-run.ts";
import type { AllotmentResult, CheckOptions, Issue } from "../functions/_shared/registrars.ts";

const U1 = "00000000-0000-4000-8000-0000000000a1";
const U2 = "00000000-0000-4000-8000-0000000000a2";
const IPO = "11111111-0000-4000-8000-000000000001";
const P = (n: number) => `22222222-0000-4000-8000-00000000000${n}`;
const NOW = Date.parse("2026-11-20T08:00:00Z");
const res = (status: AllotmentResult["status"], extra: Partial<AllotmentResult> = {}): AllotmentResult => ({ status, sharesAllotted: null, sharesApplied: null, amountRefunded: null, category: null, applicationNo: null, message: status, manualUrl: "https://example.test/status", ...extra });

// ---------------------------------------------------------------------------------------------------------
// A small made-up world
// ---------------------------------------------------------------------------------------------------------
interface World {
  deps: Deps;
  nowMs: number;
  pans: (PanRow & { user_id: string; pan: string })[];
  ipos: IpoRow[];
  apps: (AppRow & { user_id: string; ipo_id: string; pan_id: string; next_check_at?: string | null; check_lock_until?: string | null; notified_at?: string | null; result_raw?: unknown; last_error?: string | null })[];
  lookups: { driver: string; pan: string; opts?: CheckOptions }[];
  answers: Map<string, AllotmentResult | Error>; // by PAN
  gate: Gate;
  switchedOn: boolean;
  reports: boolean[];
  refs: Map<string, Issue>;
  pushes: PushItem[];
  sentKeys: Set<string>;
  allotmentPref: boolean;
  slept: number[];
  locked: Set<string>;
}

function world(driver = "mufg", allotmentDate: string | null = "2026-11-19"): World {
  const w = {
    nowMs: NOW,
    pans: [
      { id: P(1), user_id: U1, label: "Self", relation: "self", pan_last4: "000A", holder_confirmed: true, pan: "AAAPZ0000A" },
      { id: P(2), user_id: U1, label: "Father", relation: "father", pan_last4: "000B", holder_confirmed: true, pan: "AAAPZ0000B" },
      { id: P(3), user_id: U1, label: "Mother", relation: "mother", pan_last4: "000C", holder_confirmed: true, pan: "AAAPZ0000C" },
      { id: P(4), user_id: U2, label: "Someone else", relation: "self", pan_last4: "000D", holder_confirmed: true, pan: "AAAPZ0000D" },
    ],
    ipos: [{ id: IPO, slug: "alpha", name: "Alpha Tools", registrar: { name: "Registrar One", driver, status_page: "https://example.test/status" }, allotment_date: allotmentDate, listing_date: null }],
    apps: [],
    lookups: [],
    answers: new Map(),
    gate: { enabled: true, waitMs: 0, blockedUntil: null },
    switchedOn: true,
    reports: [],
    refs: new Map(),
    pushes: [],
    sentKeys: new Set(),
    allotmentPref: true,
    slept: [],
    locked: new Set(),
  } as unknown as World;
  w.deps = {
    now: () => w.nowMs,
    today: () => new Date(w.nowMs + 5.5 * 3600_000).toISOString().slice(0, 10),
    sleep: async (ms) => { w.slept.push(ms); },
    claim: async (id) => (w.locked.has(id) ? false : (w.locked.add(id), true)),
    takeTurn: async () => w.gate,
    isSwitchedOn: async () => w.switchedOn,
    report: async (_d, ok) => { w.reports.push(ok); },
    knownIssue: async (ipoId, d) => w.refs.get(`${ipoId}:${d}`) ?? null,
    rememberIssue: async (ipoId, d, issue) => { w.refs.set(`${ipoId}:${d}`, issue); },
    lookup: async (d, _name, pan, _reg, opts) => {
      if (!d || !["mufg", "bigshare", "kfintech"].includes(d)) return res("manual");
      w.lookups.push({ driver: d, pan, opts });
      const a = w.answers.get(pan) ?? res("not_found");
      if (a instanceof Error) throw a;
      return a;
    },
    updateApplication: async (id, patch) => {
      const a = w.apps.find((x) => x.id === id)!;
      Object.assign(a, patch);
      if ("check_lock_until" in patch && patch.check_lock_until === null) w.locked.delete(id);
    },
    panLabel: async (id) => w.pans.find((p) => p.id === w.apps.find((a) => a.id === id)?.pan_id)?.label ?? null,
    push: async (item) => {
      if (w.sentKeys.has(item.dedupeKey)) return false; // already sent once
      w.sentKeys.add(item.dedupeKey);
      if (!w.allotmentPref) return false;
      w.pushes.push(item);
      return true;
    },
    ownPans: async (userId, ids) => w.pans.filter((p) => p.user_id === userId && ids.includes(p.id)),
    ipo: async (id) => w.ipos.find((i) => i.id === id) ?? null,
    ensureApplication: async (userId, ipoId, panId) => {
      let a = w.apps.find((x) => x.user_id === userId && x.ipo_id === ipoId && x.pan_id === panId);
      if (!a) {
        a = { id: `app-${w.apps.length + 1}`, user_id: userId, ipo_id: ipoId, pan_id: panId, status: "pending", shares_allotted: null, shares_applied: null, last_checked_at: null, application_no: null, check_count: 0 };
        w.apps.push(a);
      }
      return a;
    },
    decryptPan: async (id) => w.pans.find((p) => p.id === w.apps.find((a) => a.id === id)?.pan_id)?.pan ?? null,
  };
  return w;
}
const results = (r: { body: Record<string, unknown> }) => r.body.results as FamilyResult[];
function dueRow(w: World, n: number, over: Partial<DueRow> = {}): DueRow {
  const pan = w.pans[n - 1];
  const app = w.apps.find((a) => a.pan_id === pan.id) ?? (() => {
    const a = { id: `app-${w.apps.length + 1}`, user_id: pan.user_id, ipo_id: IPO, pan_id: pan.id, status: "pending", shares_allotted: null, shares_applied: null, last_checked_at: null, application_no: null, check_count: 0 };
    w.apps.push(a);
    return a;
  })();
  const ipo = w.ipos[0];
  return { application_id: app.id, user_id: pan.user_id, ipo_id: IPO, slug: ipo.slug, ipo_name: ipo.name, registrar: ipo.registrar, allotment_date: ipo.allotment_date, listing_date: null, pan: pan.pan, application_no: null, status: app.status, check_count: app.check_count, registrar_driver: ipo.registrar?.driver ?? null, ...over };
}

// ---------------------------------------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------------------------------------
test("request: a family check needs a valid IPO id and 1 to 10 valid, distinct member ids", () => {
  assert.deepEqual(parseCheckRequest({ ipo_id: IPO, pan_ids: [P(1), P(2)] }), { kind: "family", ipoId: IPO, panIds: [P(1), P(2)] });
  assert.deepEqual(parseCheckRequest({ ipo_id: IPO.toUpperCase(), pan_ids: [P(1), P(1), P(1).toUpperCase()] }), { kind: "family", ipoId: IPO, panIds: [P(1)] });
  const ten = Array.from({ length: 10 }, (_, i) => `22222222-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`);
  assert.equal(parseCheckRequest({ ipo_id: IPO, pan_ids: ten }).kind, "family");
  assert.equal(MAX_PANS_PER_CHECK, 10);
  for (const bad of [null, "x", [], {}, { ipo_id: IPO }, { pan_ids: [P(1)] }, { ipo_id: "not-an-id", pan_ids: [P(1)] }, { ipo_id: IPO, pan_ids: [] }, { ipo_id: IPO, pan_ids: "x" }, { ipo_id: IPO, pan_ids: ["x"] }, { ipo_id: IPO, pan_ids: [P(1), 5] }, { ipo_id: IPO, pan_ids: [...ten, P(1)] }, { application_id: "1; drop table" }]) {
    assert.equal(parseCheckRequest(bad).kind, "invalid", JSON.stringify(bad));
  }
});

test("request: a raw PAN, a registrar name or an issue id from the app is never used", () => {
  const r = parseCheckRequest({ ipo_id: IPO, pan_ids: [P(1)], pan: "AAAPZ0000A", registrar: "kfintech", client_id: "X", driver: "mufg" });
  assert.deepEqual(r, { kind: "family", ipoId: IPO, panIds: [P(1)] });
  assert.equal(parseCheckRequest({ ipo_id: IPO, pan_ids: ["AAAPZ0000A"] }).kind, "invalid");
});

test("request: the older single-application form still works", () => {
  assert.deepEqual(parseCheckRequest({ application_id: P(1) }), { kind: "application", applicationId: P(1) });
});

// ---------------------------------------------------------------------------------------------------------
// Statuses and what is stored
// ---------------------------------------------------------------------------------------------------------
test("status names: the app is told pending and lookup_failed; a failure is never 'not allotted'", () => {
  assert.equal(userStatus("not_found"), "pending");
  assert.equal(userStatus("pending"), "pending");
  assert.equal(userStatus("error"), "lookup_failed");
  for (const s of ["allotted", "partial", "not_allotted", "not_applied", "manual"]) assert.equal(userStatus(s), s);
  assert.equal(userStatus("something-new"), "pending");
  assert.equal(userStatus(null), "pending");
});

test("outcome: allotted, partly allotted and not allotted are final and pushed", () => {
  const ctx = { allotmentDate: "2026-11-19", todayIst: "2026-11-20", nowMs: NOW };
  assert.deepEqual(outcomeOf(res("allotted", { sharesAllotted: 100, sharesApplied: 100 }), ctx), { status: "allotted", nextCheckAt: null, final: true, push: "result" });
  assert.deepEqual(outcomeOf(res("allotted", { sharesAllotted: 100, sharesApplied: null }), ctx), { status: "allotted", nextCheckAt: null, final: true, push: "result" });
  assert.equal(outcomeOf(res("allotted", { sharesAllotted: 100, sharesApplied: 300 }), ctx).status, "partial");
  assert.deepEqual(outcomeOf(res("not_allotted", { sharesAllotted: 0, sharesApplied: 100 }), ctx), { status: "not_allotted", nextCheckAt: null, final: true, push: "result" });
});

test("outcome: 'no application found' is looked at again for two days after allotment, then it is final", () => {
  const during = outcomeOf(res("not_applied"), { allotmentDate: "2026-11-19", todayIst: "2026-11-21", nowMs: NOW });
  assert.deepEqual(during, { status: "not_applied", nextCheckAt: new Date(NOW + 180 * 60_000).toISOString(), final: false, push: null });
  assert.deepEqual(outcomeOf(res("not_applied"), { allotmentDate: "2026-11-19", todayIst: "2026-11-22", nowMs: NOW }), { status: "not_applied", nextCheckAt: null, final: true, push: "not_applied" });
  assert.equal(outcomeOf(res("not_applied"), { allotmentDate: null, todayIst: "2026-11-22", nowMs: NOW }).final, false);
  assert.equal(addDays("2026-12-30", 2), "2027-01-01");
});

test("outcome: not out yet is retried in 40 minutes; a failed lookup in 30 minutes and is stored as an error", () => {
  const ctx = { allotmentDate: "2026-11-19", todayIst: "2026-11-20", nowMs: NOW };
  assert.deepEqual(outcomeOf(res("not_found"), ctx), { status: "not_found", nextCheckAt: new Date(NOW + 40 * 60_000).toISOString(), final: false, push: null });
  assert.deepEqual(outcomeOf(res("error"), ctx), { status: "error", nextCheckAt: new Date(NOW + 30 * 60_000).toISOString(), final: false, push: null });
  assert.deepEqual(outcomeOf(res("manual"), ctx), { status: "manual", nextCheckAt: null, final: true, push: "manual" });
  assert.equal(outcomeOf(res("surprise" as AllotmentResult["status"]), ctx).status, "error");
});

test("saved result: a final one is never asked for again; others have a short gap and no daily limit", () => {
  const at = (s: number) => new Date(NOW - s * 1000).toISOString();
  for (const s of ["allotted", "partial", "not_allotted"]) assert.deepEqual(savedDecision({ status: s, last_checked_at: at(99999) }, true, NOW), { lookup: false });
  assert.deepEqual(savedDecision({ status: "pending", last_checked_at: null }, true, NOW), { lookup: true });
  assert.deepEqual(savedDecision({ status: "not_found", last_checked_at: at(30) }, true, NOW), { lookup: false, retryAfterSeconds: 90 });
  assert.deepEqual(savedDecision({ status: "not_applied", last_checked_at: at(119) }, true, NOW), { lookup: false, retryAfterSeconds: 1 });
  assert.deepEqual(savedDecision({ status: "not_found", last_checked_at: at(120) }, true, NOW), { lookup: true });
  assert.deepEqual(savedDecision({ status: "error", last_checked_at: at(5) }, true, NOW), { lookup: false, retryAfterSeconds: 15 });
  assert.deepEqual(savedDecision({ status: "error", last_checked_at: at(20) }, true, NOW), { lookup: true });
  assert.deepEqual(savedDecision({ status: "manual", last_checked_at: at(1) }, true, NOW), { lookup: true }); // the registrar has been switched on since
  assert.deepEqual(savedDecision({ status: "pending", last_checked_at: null }, false, NOW), { lookup: false });
  // 500 checks spread over a day are all allowed: the only rule is the gap since the last one
  for (let i = 0; i < 500; i++) assert.equal(savedDecision({ status: "not_found", last_checked_at: at(170) }, true, NOW).lookup, true);
});

test("what is kept from a lookup is a short note, not the registrar's reply", () => {
  const note = storedNote(res("allotted", { message: "Allotted 100 shares", sharesAllotted: 100 }), "kfintech");
  assert.deepEqual(note, { source: "auto", driver: "kfintech", message: "Allotted 100 shares" });
  assert.equal(storedNote(res("error", { message: "x".repeat(900) }), null).message.length, 160);
});

test("messages are plain sentences for every status", () => {
  const o = { registrarName: "KFin", allotmentDate: "2026-11-19", sharesAllotted: 40 };
  assert.equal(messageFor("allotted", o), "40 shares allotted");
  assert.equal(messageFor("partial", o), "Partly allotted: 40 shares");
  assert.equal(messageFor("not_allotted", o), "Not allotted");
  assert.equal(messageFor("not_applied", o), "No application found for this PAN");
  assert.equal(messageFor("manual", o), "KFin needs a check on its own page");
  assert.equal(messageFor("pending", { ...o, beforeAllotment: true }), "Allotment is expected on 2026-11-19");
  assert.equal(messageFor("pending", o), "Result not available yet. We will keep checking.");
  assert.equal(messageFor("lookup_failed", { ...o, retryAfterSeconds: 15 }), "Could not check right now. Try again in 15 seconds.");
  assert.doesNotMatch(messageFor("lookup_failed", o), /not allotted/i);
});

// ---------------------------------------------------------------------------------------------------------
// Push wording
// ---------------------------------------------------------------------------------------------------------
test("push: names the IPO and the family member, never any part of a PAN", () => {
  const a = { applicationId: "app-1", ipoName: "Alpha Tools", label: "Father", sharesAllotted: 120, sharesApplied: 240, registrarName: "KFin" };
  const all = [
    pushText("result", { ...a, status: "allotted" }),
    pushText("result", { ...a, status: "partial" }),
    pushText("result", { ...a, status: "not_allotted" }),
    pushText("not_applied", { ...a, status: "not_applied" }),
    pushText("manual", { ...a, status: "manual" }),
  ];
  assert.equal(all[0].title, "🎉 Allotted: Alpha Tools");
  assert.equal(all[0].body, "Father: 120 shares allotted of 240 applied. Shares credit to demat before listing.");
  assert.equal(all[1].title, "Partly allotted: Alpha Tools");
  assert.equal(all[2].title, "Not allotted: Alpha Tools");
  assert.equal(all[3].title, "No application found: Alpha Tools");
  assert.equal(all[4].title, "Check your Alpha Tools allotment");
  for (const t of all) {
    assert.ok(t.body.startsWith("Father: "), t.body);
    assert.doesNotMatch(`${t.title} ${t.body}`, /[A-Z]{5}[0-9]{4}[A-Z]|••|\b000[A-D]\b|PAN copied/);
  }
  assert.equal(all[0].dedupeKey, "allotment_result:app-1");
  assert.equal(all[2].dedupeKey, "allotment_result:app-1"); // one result push per application, whatever it was
  assert.equal(all[3].dedupeKey, "allotment_not_applied:app-1");
  assert.equal(all[4].dedupeKey, "allotment_manual:app-1");
  assert.equal(pushText("result", { ...a, label: null, status: "not_allotted" }).body, "no allotment this time. Refund/unblock is usually within 1–2 working days.");
});

// ---------------------------------------------------------------------------------------------------------
// Scheduled run (one application)
// ---------------------------------------------------------------------------------------------------------
test("scheduled: pending to allotted is stored, pushed once, and not pushed again", async () => {
  const w = world();
  w.answers.set("AAAPZ0000A", res("allotted", { sharesAllotted: 120, sharesApplied: 120, applicationNo: "A1", issue: { id: "77", name: "Alpha Tools Ltd" } }));
  const r = await processRow(w.deps, dueRow(w, 1), { push: true });
  assert.equal(r.stored, "allotted");
  assert.equal(r.pushed, true);
  const app = w.apps[0];
  assert.equal(app.status, "allotted");
  assert.equal(app.shares_allotted, 120);
  assert.equal(app.next_check_at, null);
  assert.ok(app.notified_at);
  assert.deepEqual(app.result_raw, { source: "auto", driver: "mufg", message: "allotted" });
  assert.equal(app.check_lock_until, null);
  assert.equal(w.pushes.length, 1);
  assert.equal(w.pushes[0].title, "🎉 Allotted: Alpha Tools");
  assert.ok(w.pushes[0].body.startsWith("Self: "));
  assert.ok(!JSON.stringify(w.pushes).includes("AAAPZ0000A") && !JSON.stringify(w.pushes).includes("000A"));
  assert.deepEqual(w.refs.get(`${IPO}:mufg`), { id: "77", name: "Alpha Tools Ltd" });
  assert.deepEqual(w.reports, [true]);
  // a second run for the same application does not push again
  const again = await processRow(w.deps, dueRow(w, 1), { push: true });
  assert.equal(again.pushed, false);
  assert.equal(w.pushes.length, 1);
});

test("scheduled: pending to not allotted is pushed; the remembered issue is reused", async () => {
  const w = world();
  w.refs.set(`${IPO}:mufg`, { id: "77", name: "Alpha Tools Ltd" });
  w.answers.set("AAAPZ0000B", res("not_allotted", { sharesAllotted: 0, sharesApplied: 120 }));
  const r = await processRow(w.deps, dueRow(w, 2), { push: true });
  assert.equal(r.stored, "not_allotted");
  assert.equal(w.pushes[0].title, "Not allotted: Alpha Tools");
  assert.ok(w.pushes[0].body.startsWith("Father: "));
  assert.deepEqual(w.lookups[0].opts, { issue: { id: "77", name: "Alpha Tools Ltd" }, switchedOn: true });
});

test("scheduled: the allotment setting switched off means nothing is delivered", async () => {
  const w = world();
  w.allotmentPref = false;
  w.answers.set("AAAPZ0000A", res("allotted", { sharesAllotted: 10, sharesApplied: 10 }));
  const r = await processRow(w.deps, dueRow(w, 1), { push: true });
  assert.equal(r.stored, "allotted");
  assert.equal(r.pushed, false);
  assert.equal(w.pushes.length, 0);
  assert.equal(w.apps[0].notified_at, undefined);
});

test("scheduled: a failed lookup is stored as an error, retried later, reported to the gate, and not pushed", async () => {
  const w = world();
  w.answers.set("AAAPZ0000A", res("error", { message: "MUFG IPO.aspx/SearchOnPan HTTP 500" }));
  const r = await processRow(w.deps, dueRow(w, 1), { push: true });
  assert.equal(r.stored, "error");
  assert.equal(w.apps[0].status, "error");
  assert.equal(w.apps[0].last_error, "MUFG IPO.aspx/SearchOnPan HTTP 500");
  assert.equal(w.apps[0].next_check_at, new Date(NOW + 30 * 60_000).toISOString());
  assert.equal(w.apps[0].shares_allotted, null);
  assert.deepEqual(w.reports, [false]);
  assert.equal(w.pushes.length, 0);
});

test("scheduled: 'no application found' is silent while it is still being re-checked and pushed once when final", async () => {
  const w = world();
  w.answers.set("AAAPZ0000A", res("not_applied"));
  let r = await processRow(w.deps, dueRow(w, 1), { push: true });
  assert.equal(r.stored, "not_applied");
  assert.equal(w.pushes.length, 0);
  assert.ok(w.apps[0].next_check_at);
  w.nowMs = Date.parse("2026-11-23T08:00:00Z"); // past the two days
  r = await processRow(w.deps, dueRow(w, 1), { push: true });
  assert.equal(w.apps[0].next_check_at, null);
  assert.equal(w.pushes.length, 1);
  assert.equal(w.pushes[0].title, "No application found: Alpha Tools");
});

test("scheduled: a registrar with a CAPTCHA gets no request and one reminder", async () => {
  const w = world("maashitla");
  const r = await processRow(w.deps, dueRow(w, 1), { push: true });
  assert.equal(r.stored, "manual");
  assert.equal(w.lookups.length, 0);
  assert.equal(w.pushes[0].title, "Check your Alpha Tools allotment");
  await processRow(w.deps, dueRow(w, 1), { push: true });
  assert.equal(w.pushes.length, 1);
});

test("scheduled: KFintech switched off behaves exactly like a manual registrar; switched on it is looked up", async () => {
  const off = world("kfintech");
  off.gate = { enabled: false, waitMs: 0, blockedUntil: null };
  const r = await processRow(off.deps, dueRow(off, 1), { push: true });
  assert.equal(r.stored, "manual");
  assert.equal(off.lookups.length, 0);
  assert.equal(off.apps[0].check_lock_until, null);
  const on = world("kfintech");
  on.answers.set("AAAPZ0000A", res("allotted", { sharesAllotted: 5, sharesApplied: 5 }));
  assert.equal((await processRow(on.deps, dueRow(on, 1), { push: true })).stored, "allotted");
  assert.equal(on.lookups[0].driver, "kfintech");
});

test("scheduled: before the allotment date nothing is asked; the check is moved to that day", async () => {
  const w = world("mufg", "2026-11-25");
  const r = await processRow(w.deps, dueRow(w, 1), { push: true });
  assert.equal(r.stored, null);
  assert.equal(r.skipped, "early");
  assert.equal(w.lookups.length, 0);
  assert.equal(w.apps[0].next_check_at, "2026-11-25T04:30:00Z");
});

test("registrar spacing: the lookup waits its turn; a paused or crowded registrar is not asked at all", async () => {
  const w = world();
  w.gate = { enabled: true, waitMs: 1200, blockedUntil: null };
  await processRow(w.deps, dueRow(w, 1), { push: true });
  assert.deepEqual(w.slept, [1200]);
  assert.equal(w.lookups.length, 1);

  const paused = world();
  const until = new Date(NOW + 600_000).toISOString();
  paused.gate = { enabled: true, waitMs: 0, blockedUntil: until };
  const r = await processRow(paused.deps, dueRow(paused, 1), { push: true });
  assert.deepEqual([r.stored, r.skipped, r.retryAfterSeconds], [null, "paused", 600]);
  assert.equal(paused.lookups.length, 0);
  assert.equal(paused.apps[0].next_check_at, until);
  assert.equal(paused.apps[0].status, "pending"); // nothing was recorded against the person
  assert.equal(paused.apps[0].check_count, 0);
  assert.equal(paused.locked.size, 0);

  const busy = world();
  busy.gate = { enabled: true, waitMs: 9000, blockedUntil: null };
  const b = await processRow(busy.deps, dueRow(busy, 1), { manualCheck: true, push: false });
  assert.deepEqual([b.stored, b.skipped], [null, "busy"]);
  assert.equal(busy.lookups.length, 0);
  assert.equal(busy.apps[0].next_check_at, undefined); // a check by hand does not change the schedule
});

test("duplicate request: a second lookup for the same person and IPO does not run while the first is in progress", async () => {
  const w = world();
  const row = dueRow(w, 1);
  w.locked.add(row.application_id);
  const r = await processRow(w.deps, row, { manualCheck: true, push: false });
  assert.deepEqual([r.stored, r.skipped], [null, "in_progress"]);
  assert.equal(w.lookups.length, 0);
});

// ---------------------------------------------------------------------------------------------------------
// Family check
// ---------------------------------------------------------------------------------------------------------
test("family: one person", async () => {
  const w = world();
  w.answers.set("AAAPZ0000A", res("allotted", { sharesAllotted: 120, sharesApplied: 120 }));
  const r = await familyCheck(w.deps, U1, IPO, [P(1)]);
  assert.equal(r.status, 200);
  const [one] = results(r);
  assert.deepEqual({ ...one, last_checked_at: null }, { pan_id: P(1), application_id: "app-1", label: "Self", relation: "self", pan_last4: "000A", status: "allotted", shares_allotted: 120, shares_applied: 120, message: "120 shares allotted", last_checked_at: null, can_retry: false, retry_after_seconds: null, manual_url: "https://example.test/status" });
  assert.deepEqual(r.body.ipo, { id: IPO, name: "Alpha Tools", slug: "alpha", allotment_date: "2026-11-19", registrar: "Registrar One", automatic: true, manual_url: "https://example.test/status" });
  assert.equal(w.pushes.length, 0); // the person is looking at the screen
  assert.ok(!JSON.stringify(r.body).includes("AAAPZ0000A"));
});

test("family: several people get one result each, one after another", async () => {
  const w = world();
  w.answers.set("AAAPZ0000A", res("allotted", { sharesAllotted: 100, sharesApplied: 300 }));
  w.answers.set("AAAPZ0000B", res("not_allotted", { sharesAllotted: 0, sharesApplied: 100 }));
  w.answers.set("AAAPZ0000C", res("not_applied"));
  const r = await familyCheck(w.deps, U1, IPO, [P(1), P(2), P(3)]);
  assert.deepEqual(results(r).map((x) => [x.label, x.status, x.shares_allotted, x.shares_applied]), [["Self", "partial", 100, 300], ["Father", "not_allotted", 0, 100], ["Mother", "not_applied", null, null]]);
  assert.deepEqual(w.lookups.map((l) => l.pan), ["AAAPZ0000A", "AAAPZ0000B", "AAAPZ0000C"]);
  assert.equal(w.apps.length, 3);
  assert.deepEqual(results(r).map((x) => x.can_retry), [false, false, true]);
});

test("family: one lookup fails, the others still get their results, and the failure is not 'not allotted'", async () => {
  const w = world();
  w.answers.set("AAAPZ0000A", res("allotted", { sharesAllotted: 10, sharesApplied: 10 }));
  w.answers.set("AAAPZ0000B", new Error("boom AAAPZ0000B"));
  w.answers.set("AAAPZ0000C", res("error", { message: "MUFG HTTP 503" }));
  const r = await familyCheck(w.deps, U1, IPO, [P(2), P(1), P(3)]);
  assert.equal(r.status, 200);
  const out = results(r);
  assert.deepEqual(out.map((x) => x.status), ["lookup_failed", "allotted", "lookup_failed"]);
  assert.deepEqual(out.map((x) => x.shares_allotted), [null, 10, null]);
  assert.ok(out[0].can_retry && out[2].can_retry);
  assert.ok(!JSON.stringify(r.body).includes("AAAPZ0000B"));
  assert.ok(!JSON.stringify(r.body).includes("boom"));
});

test("family: a person who belongs to another account, or does not exist, stops the whole request with one answer", async () => {
  const w = world();
  for (const ids of [[P(1), P(4)], [P(4)], [P(9)]]) {
    const r = await familyCheck(w.deps, U1, IPO, ids);
    assert.equal(r.status, 404);
    assert.deepEqual(r.body.details, { code: "PAN_NOT_FOUND" });
  }
  assert.equal(w.lookups.length, 0);
  assert.equal(w.apps.length, 0);
});

test("family: an IPO that does not exist", async () => {
  const w = world();
  const r = await familyCheck(w.deps, U1, "11111111-0000-4000-8000-000000000099", [P(1)]);
  assert.equal(r.status, 404);
  assert.deepEqual(r.body.details, { code: "IPO_NOT_FOUND" });
  assert.equal(w.lookups.length, 0);
});

test("family: a PAN without the holder's permission on record is not used; the app is told which", async () => {
  const w = world();
  w.pans[1].holder_confirmed = false;
  const r = await familyCheck(w.deps, U1, IPO, [P(1), P(2)]);
  assert.equal(r.status, 409);
  assert.deepEqual(r.body.details, { code: "CONSENT_REQUIRED", pan_ids: [P(2)] });
  assert.equal(w.lookups.length, 0);
  assert.equal(w.apps.length, 0);
});

test("family: a final result is returned as saved; a recent non-final one is not asked again until the gap has passed", async () => {
  const w = world();
  w.answers.set("AAAPZ0000A", res("allotted", { sharesAllotted: 10, sharesApplied: 10 }));
  w.answers.set("AAAPZ0000B", res("not_found"));
  await familyCheck(w.deps, U1, IPO, [P(1), P(2)]);
  assert.equal(w.lookups.length, 2);
  w.nowMs += 30_000;
  const again = await familyCheck(w.deps, U1, IPO, [P(1), P(2)]);
  assert.equal(w.lookups.length, 2); // nothing new was sent to the registrar
  assert.deepEqual(results(again).map((x) => [x.status, x.retry_after_seconds]), [["allotted", null], ["pending", 90]]);
  w.nowMs += 100_000;
  await familyCheck(w.deps, U1, IPO, [P(1), P(2)]);
  assert.deepEqual(w.lookups.map((l) => l.pan), ["AAAPZ0000A", "AAAPZ0000B", "AAAPZ0000B"]);
});

test("family: there is no daily limit; a failed lookup can be retried after 20 seconds, as often as needed", async () => {
  const w = world();
  w.answers.set("AAAPZ0000A", res("error", { message: "down" }));
  for (let i = 0; i < 60; i++) {
    const r = await familyCheck(w.deps, U1, IPO, [P(1)]);
    assert.equal(results(r)[0].status, "lookup_failed");
    w.nowMs += 21_000;
  }
  assert.equal(w.lookups.length, 60);
});

test("family: a check that is already running for a person shows what is saved instead of starting another", async () => {
  const w = world();
  await familyCheck(w.deps, U1, IPO, [P(1)]); // creates the application (pending, not found)
  w.nowMs += 200_000;
  w.locked.add("app-1");
  const r = await familyCheck(w.deps, U1, IPO, [P(1)]);
  assert.equal(w.lookups.length, 1);
  assert.deepEqual([results(r)[0].status, results(r)[0].retry_after_seconds], ["pending", 30]);
});

test("family: before the allotment date the people are tracked and nothing is sent to the registrar", async () => {
  const w = world("mufg", "2026-11-25");
  const r = await familyCheck(w.deps, U1, IPO, [P(1), P(2)]);
  assert.deepEqual(results(r).map((x) => [x.status, x.message, x.can_retry]), [["pending", "Allotment is expected on 2026-11-25", false], ["pending", "Allotment is expected on 2026-11-25", false]]);
  assert.equal(w.apps.length, 2);
  assert.equal(w.lookups.length, 0);
});

test("family: a registrar that is not automatic gives 'manual' with the registrar's page, and no PAN leaves the server", async () => {
  for (const d of ["maashitla", "skyline", ""]) {
    const w = world(d);
    const r = await familyCheck(w.deps, U1, IPO, [P(1), P(2)]);
    assert.deepEqual(results(r).map((x) => [x.status, x.manual_url, x.can_retry]), [["manual", "https://example.test/status", false], ["manual", "https://example.test/status", false]], d);
    assert.equal(w.lookups.length, 0);
    assert.equal((r.body.ipo as { automatic: boolean }).automatic, false);
  }
  const kfin = world("kfintech");
  kfin.switchedOn = false;
  assert.equal(results(await familyCheck(kfin.deps, U1, IPO, [P(1)]))[0].status, "manual");
  assert.equal(kfin.lookups.length, 0);
});

test("family: a paused registrar is reported as 'could not check' with a time to try again", async () => {
  const w = world();
  w.gate = { enabled: true, waitMs: 0, blockedUntil: new Date(NOW + 300_000).toISOString() };
  const r = await familyCheck(w.deps, U1, IPO, [P(1)]);
  assert.deepEqual([results(r)[0].status, results(r)[0].retry_after_seconds], ["lookup_failed", 300]);
  assert.equal(w.lookups.length, 0);
});

test("family: a request that runs out of time reports the rest as 'could not check' instead of holding on", async () => {
  const w = world();
  w.answers.set("AAAPZ0000A", res("allotted", { sharesAllotted: 1, sharesApplied: 1 }));
  const lookup = w.deps.lookup;
  w.deps.lookup = async (...a) => { w.nowMs += 120_000; return await lookup(...a); };
  const r = await familyCheck(w.deps, U1, IPO, [P(1), P(2), P(3)]);
  assert.deepEqual(results(r).map((x) => x.status), ["allotted", "lookup_failed", "lookup_failed"]);
  assert.equal(w.lookups.length, 1);
});

test("family: a database problem is a server error, not a result", async () => {
  const w = world();
  w.deps.ownPans = async () => null;
  assert.equal((await familyCheck(w.deps, U1, IPO, [P(1)])).status, 500);
  const w2 = world();
  w2.deps.ipo = async () => undefined;
  assert.equal((await familyCheck(w2.deps, U1, IPO, [P(1)])).status, 500);
  const w3 = world();
  w3.deps.ensureApplication = async () => null;
  assert.equal(results(await familyCheck(w3.deps, U1, IPO, [P(1)]))[0].status, "lookup_failed");
});
