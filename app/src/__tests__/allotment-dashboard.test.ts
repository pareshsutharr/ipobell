/// <reference types="node" />
// The Allotment tab: which IPOs can be checked now, the dashboard numbers, and the path used while the server
// only has the older single check. PANs here are not real.
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";

import { allotmentStage, bucketOf, BUCKET_LABEL, dashboardStats, legacyAutomatic, legacyResult, splitByStage, todayIst } from "@/features/applications/family";

const SRC = join(__dirname, "..");
const read = (...p: string[]) => readFileSync(join(SRC, ...p), "utf8");
const TODAY = "2026-11-20";

describe("which IPOs can be checked", () => {
  it("knows today's date in India", () => {
    expect(todayIst(new Date("2026-11-19T18:29:00Z"))).toBe("2026-11-19");
    expect(todayIst(new Date("2026-11-19T18:31:00Z"))).toBe("2026-11-20"); // just past midnight in India
  });

  it("an IPO is ready once its allotment date has passed, on the day itself, or when it is listed", () => {
    expect(allotmentStage({ allotment_date: "2026-11-19", status: "closed" }, TODAY)).toBe("out");
    expect(allotmentStage({ allotment_date: "2026-11-20", status: "closed" }, TODAY)).toBe("today");
    expect(allotmentStage({ allotment_date: "2026-11-21", status: "closed" }, TODAY)).toBe("later");
    expect(allotmentStage({ allotment_date: "2026-11-27", status: "upcoming" }, TODAY)).toBe("later");
    expect(allotmentStage({ allotment_date: null, status: "upcoming" }, TODAY)).toBe("unknown");
    expect(allotmentStage({ allotment_date: "soon", status: "open" }, TODAY)).toBe("unknown");
    expect(allotmentStage({ allotment_date: null, status: "listed" }, TODAY)).toBe("out");
    expect(allotmentStage({ allotment_date: "2026-11-25", status: "listed" }, TODAY)).toBe("out");
  });

  it("puts IPOs with results out first (newest first) and keeps upcoming ones apart (soonest first)", () => {
    const list = [
      { id: "up2", allotment_date: "2026-11-27", status: "upcoming" },
      { id: "old", allotment_date: "2026-11-05", status: "listed" },
      { id: "tba", allotment_date: null, status: "upcoming" },
      { id: "new", allotment_date: "2026-11-19", status: "closed" },
      { id: "today", allotment_date: "2026-11-20", status: "closed" },
      { id: "up1", allotment_date: "2026-11-24", status: "open" },
      { id: "new", allotment_date: "2026-11-19", status: "closed" }, // listed twice: shown once
    ];
    const { ready, later } = splitByStage(list, TODAY);
    expect(ready.map((i) => i.id)).toEqual(["today", "new", "old"]);
    expect(later.map((i) => i.id)).toEqual(["up1", "up2", "tba"]);
    expect(splitByStage([], TODAY)).toEqual({ ready: [], later: [] });
  });

  it("the picker shows results-out IPOs first and upcoming ones in their own section", () => {
    const add = read("app", "(tabs)", "(home,watchlist,allotment,profile,business)", "applications", "add.tsx");
    expect(add).toContain("splitByStage(list)");
    expect(add.indexOf('t("allotment.add.outCheckNow")')).toBeGreaterThan(0);
    expect(add.indexOf('t("allotment.add.outCheckNow")')).toBeLessThan(add.indexOf('t("allotment.add.notOutTrack")'));
  });
});

describe("dashboard", () => {
  const apps = [
    { status: "allotted", ipo_id: "a", shares_allotted: 800 },
    { status: "partial", ipo_id: "a", shares_allotted: 100 },
    { status: "not_allotted", ipo_id: "a", shares_allotted: 0 },
    { status: "not_allotted", ipo_id: "b", shares_allotted: null },
    { status: "pending", ipo_id: "b" },
    { status: "not_found", ipo_id: "c" },
    { status: "manual", ipo_id: "c" },
    { status: "error", ipo_id: "c" },
    { status: "not_applied", ipo_id: "c" },
  ];

  it("counts members, applications, IPOs and each kind of result", () => {
    expect(dashboardStats(apps, 4)).toEqual({ members: 4, applied: 9, ipos: 3, allotted: 2, notAllotted: 2, inProgress: 4, noApplication: 1, sharesAllotted: 900 });
    expect(dashboardStats([], 0)).toEqual({ members: 0, applied: 0, ipos: 0, allotted: 0, notAllotted: 0, inProgress: 0, noApplication: 0, sharesAllotted: 0 });
  });

  it("every application is in exactly one group, and a failed check is never counted as not allotted", () => {
    const s = dashboardStats(apps, 4);
    expect(s.allotted + s.notAllotted + s.inProgress + s.noApplication).toBe(s.applied);
    expect(bucketOf("error")).toBe("in_progress");
    expect(bucketOf("lookup_failed")).toBe("in_progress");
    expect(bucketOf("not_applied")).toBe("no_application");
    expect(bucketOf("partial")).toBe("allotted");
    expect(bucketOf("something-new")).toBe("in_progress");
    expect(Object.keys(BUCKET_LABEL)).toEqual(["allotted", "not_allotted", "in_progress", "no_application"]);
  });

  it("Allotment is a bottom tab with its dashboard, and the shared screens open inside it", () => {
    const tabs = read("app", "(tabs)", "_layout.tsx");
    expect(tabs).toContain('name="(allotment)"');
    expect(tabs).toContain('title: t("tabs.allotment")');
    expect([...tabs.matchAll(/<Tabs\.Screen/g)]).toHaveLength(7); // News, then My Business for business owners
    const stack = read("app", "(tabs)", "(home,watchlist,allotment,profile,business)", "_layout.tsx");
    expect(stack).toContain('allotment: { anchor: "allotment" }');
    const screen = read("app", "(tabs)", "(allotment)", "allotment.tsx");
    for (const label of ['label={t("allotment.tile.members")}', 'label={t("allotment.tile.applied")}', 'label={t("allotment.status.allotted")}', 'label={t("allotment.status.notAllotted")}']) expect(screen).toContain(label);
    expect(screen).toContain("noBack");
    expect(screen).toContain("dashboardStats(");
  });
});

describe("while the server only has the older single check", () => {
  const pan = { id: "p1", label: "Father", relation: "father", pan_last4: "000B" };
  const app = (status: string, over: object = {}) => ({ id: "a1", status, shares_allotted: null, shares_applied: null, last_checked_at: null, ...over });
  const ipo = (over: object = {}) => ({ allotment_date: "2026-11-19", status: "closed", registrarName: "MUFG Intime", driver: "mufg", manualUrl: "https://example.test/s", ...over });
  const run = (o: Partial<Parameters<typeof legacyResult>[0]>) => legacyResult({ pan, application: app("pending"), ipo: ipo(), checked: null, today: TODAY, nowIso: "2026-11-20T08:00:00.000Z", ...o });

  it("knows which registrars the older function checks", () => {
    for (const d of ["mufg", "linkintime", "bigshare", "MUFG"]) expect(legacyAutomatic(d)).toBe(true);
    for (const d of ["kfintech", "maashitla", "", null]) expect(legacyAutomatic(d)).toBe(false);
  });

  it("allotted, partly allotted and not allotted", () => {
    expect(run({ checked: { ok: true, status: "allotted", shares_allotted: 120, shares_applied: 120 } })).toMatchObject({ status: "allotted", sharesAllotted: 120, sharesApplied: 120, message: "120 shares allotted", canRetry: false, label: "Father", panLast4: "000B", applicationId: "a1" });
    expect(run({ checked: { ok: true, status: "allotted", shares_allotted: 120, shares_applied: 360 } })).toMatchObject({ status: "partial", message: "Partly allotted: 120 shares" });
    expect(run({ checked: { ok: true, status: "not_allotted", shares_allotted: 0, shares_applied: 120 } })).toMatchObject({ status: "not_allotted", sharesAllotted: 0, sharesApplied: 120, message: "Not allotted" });
  });

  it("'not found' from the older function: no application once allotment is out, otherwise not available yet; never not allotted", () => {
    // what the live function answered on 17 Nov 2026 for a PAN with no application in a listed IPO
    const none = run({ checked: { ok: true, status: "not_found", message: "No application found for this PAN yet" } });
    expect(none).toMatchObject({ status: "not_applied", message: "No application found for this PAN", sharesAllotted: null, canRetry: true });
    // the IPO is not on the registrar's list yet
    const early = run({ checked: { ok: true, status: "not_found", message: "IPO not listed on MUFG Intime yet" } });
    expect(early).toMatchObject({ status: "pending", canRetry: true });
    // on allotment day the registrar may still be loading its data
    expect(run({ ipo: ipo({ allotment_date: TODAY }), checked: { ok: true, status: "not_found", message: "No application found for this PAN yet" } })).toMatchObject({ status: "pending" });
    expect(run({ checked: { ok: true, status: "not_found" } })).toMatchObject({ status: "pending" });
    for (const r of [none, early]) expect(r.message).not.toMatch(/not allotted/i);
  });

  it("a failed check, in any form, is 'could not check'", () => {
    for (const checked of [{ ok: false }, { ok: false, status: "error" }, { ok: false, status: undefined }, { ok: true, status: "weird" }]) {
      expect(run({ checked })).toMatchObject({ status: "lookup_failed", sharesAllotted: null, canRetry: true, message: "Could not check right now. Please try again." });
    }
    expect(run({ application: null })).toMatchObject({ status: "lookup_failed", applicationId: null });
  });

  it("a saved final result is shown as it is, without asking again", () => {
    expect(run({ application: app("allotted", { shares_allotted: 800, shares_applied: 800, last_checked_at: "2026-11-19T10:00:00Z" }) })).toMatchObject({ status: "allotted", sharesAllotted: 800, lastCheckedAt: "2026-11-19T10:00:00Z", canRetry: false });
    expect(run({ application: app("not_allotted") })).toMatchObject({ status: "not_allotted", sharesAllotted: 0 });
  });

  it("a registrar the server cannot check is 'check on its page', and an IPO that is not out yet is 'pending'", () => {
    expect(run({ ipo: ipo({ driver: "kfintech", registrarName: "KFin Technologies" }) })).toMatchObject({ status: "manual", message: "KFin Technologies needs a check on its own page", canRetry: false, manualUrl: "https://example.test/s" });
    expect(run({ ipo: ipo({ allotment_date: "2026-11-25" }) })).toMatchObject({ status: "pending", message: "Allotment is expected on 2026-11-25", canRetry: false });
    expect(run({ ipo: ipo({ allotment_date: null, status: "open" }) })).toMatchObject({ status: "pending", message: "The allotment date has not been announced yet." });
  });

  it("the app falls back to this path only when the server does not have the family check", () => {
    const api = read("features", "applications", "api.ts");
    expect(api).toContain('if (e instanceof FamilyError && e.kind === "not_set_up") return await checkFamilyOneByOne(ipoId, panIds, t);');
    const legacy = api.slice(api.indexOf("async function checkFamilyOneByOne"), api.indexOf("async function checkFamilyOnServer"));
    expect(legacy).toContain('throw new FamilyError("consent", unconfirmed)'); // permission is still required
    expect(legacy).not.toMatch(/revealPan|p_pan\b/); // a PAN never leaves the phone here either
  });
});
