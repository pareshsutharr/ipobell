/// <reference types="node" />
// Family members and allotment results: the rules the screens rely on, and that the app, the server function
// and the database agree. PANs here are not real (the 0000 serial is never issued).
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";

import {
  canAddMember, classifyFamilyError, cleanName, FAILURE_TEXT, FAMILY_STATUSES, familyStatus, isGuestUser, isRelation, MAX_FAMILY_PANS, mayAutoCheck, memberCounter,
  PAN_CONSENT_VERSION, PAN_HOLDER_CONSENT_TEXT, parseFamilyCheck, relationLabel, RELATIONS, sharesLine, statusLook, suggestedName, summaryLine,
} from "@/features/applications/family";

const ROOT = join(__dirname, "..", "..", "..");
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), "utf8");
const MIGRATION = read("supabase", "migrations", "20261117000200_family_allotment_tracker.sql");
const APP = join("app", "src");

const row = (over: Record<string, unknown> = {}) => ({
  pan_id: "22222222-0000-4000-8000-000000000001", application_id: "33333333-0000-4000-8000-000000000001", label: "Father", relation: "father", pan_last4: "000B",
  status: "allotted", shares_allotted: 120, shares_applied: 240, message: "120 shares allotted", last_checked_at: "2026-11-20T08:00:00.000Z", can_retry: false, retry_after_seconds: null,
  manual_url: "https://example.test/status", ...over,
});
const reply = (results: unknown[], ipo: Record<string, unknown> = {}) => ({ ok: true, ipo: { id: "11111111-0000-4000-8000-000000000001", name: "Alpha Tools", registrar: "Registrar One", automatic: true, allotment_date: "2026-11-19", manual_url: "https://example.test/status", ...ipo }, results });

describe("family members", () => {
  it("offers the eight relations, in order", () => {
    expect(RELATIONS.map((r) => r.label)).toEqual(["Self", "Father", "Mother", "Brother", "Sister", "Spouse", "Other", "Custom"]);
    expect(isRelation("spouse")).toBe(true);
    for (const bad of ["uncle", "", null, 5, "SELF"]) expect(isRelation(bad)).toBe(false);
  });

  it("the database accepts exactly the same relations", () => {
    const list = /relation is null or relation in \(([^)]+)\)/.exec(MIGRATION)?.[1] ?? "";
    expect([...list.matchAll(/'([a-z]+)'/g)].map((m) => m[1])).toEqual(RELATIONS.map((r) => r.key));
  });

  it("shows a relation only when it adds something", () => {
    expect(relationLabel("father")).toBe("Father");
    expect(relationLabel("other")).toBe("Other");
    expect(relationLabel("custom")).toBeNull();
    expect(relationLabel(null)).toBeNull(); // saved before relations existed
    expect(relationLabel("uncle")).toBeNull();
    expect(suggestedName("mother")).toBe("Mother");
    expect(suggestedName("custom")).toBe("");
    expect(suggestedName("other")).toBe("");
  });

  it("needs a name of 1 to 40 characters", () => {
    expect(cleanName("  Dad   Sharma ")).toBe("Dad Sharma");
    expect(cleanName("")).toBeNull();
    expect(cleanName("   ")).toBeNull();
    expect(cleanName("x".repeat(40))).toHaveLength(40);
    expect(cleanName("x".repeat(41))).toBeNull();
  });

  it("allows up to 10 members; an account already above 10 keeps them but cannot add", () => {
    expect(MAX_FAMILY_PANS).toBe(10);
    expect(canAddMember(0)).toBe(true);
    expect(canAddMember(9)).toBe(true);
    expect(canAddMember(10)).toBe(false);
    expect(canAddMember(12)).toBe(false);
    expect(memberCounter(3)).toBe("3 / 10");
    expect(memberCounter(12)).toBe("12 / 10");
    expect(MIGRATION).toMatch(/if v_count >= 10 then\s+raise exception 'PAN_LIMIT'/);
    expect(read("supabase", "functions", "_shared", "allotment.ts")).toContain("export const MAX_PANS_PER_CHECK = 10;");
  });

  it("the migration never deletes a saved PAN or fills in consent for old rows", () => {
    expect(MIGRATION).not.toMatch(/delete from public\.user_pans/i);
    expect(MIGRATION).not.toMatch(/drop table/i);
    expect(MIGRATION).not.toMatch(/truncate/i);
    expect(MIGRATION).not.toMatch(/update public\.user_pans\s+set holder_confirmed = true\s*;/i);
    expect(MIGRATION).toContain("add column if not exists holder_confirmed boolean not null default false");
    expect(MIGRATION).not.toMatch(/cron\.(schedule|unschedule)/); // the checking schedule is untouched
  });

  it("the consent wording names the holder's authorisation and its version matches the database", () => {
    expect(PAN_HOLDER_CONSENT_TEXT).toMatch(/this person has authorised me to use their PAN/);
    expect(PAN_HOLDER_CONSENT_TEXT).toMatch(/IPO allotment status/);
    expect(PAN_HOLDER_CONSENT_TEXT).toMatch(/registrar/);
    expect(MIGRATION).toContain(`select '${PAN_CONSENT_VERSION}'::text`);
  });

  it("a guest is anyone without a real account", () => {
    expect(isGuestUser(null)).toBe(true);
    expect(isGuestUser(undefined)).toBe(true);
    expect(isGuestUser({ is_anonymous: true })).toBe(true);
    expect(isGuestUser({ is_anonymous: false })).toBe(false);
    expect(isGuestUser({})).toBe(false);
  });
});

describe("allotment statuses", () => {
  it("maps what is stored to what is shown; a failure is never 'not allotted'", () => {
    expect(familyStatus("not_found")).toBe("pending");
    expect(familyStatus("pending")).toBe("pending");
    expect(familyStatus("error")).toBe("lookup_failed");
    expect(familyStatus("lookup_failed")).toBe("lookup_failed");
    for (const s of ["allotted", "partial", "not_allotted", "not_applied", "manual"]) expect(familyStatus(s)).toBe(s);
    expect(familyStatus("something-new")).toBe("pending");
    expect(familyStatus(null)).toBe("pending");
  });

  it("every status has a label, a colour and an icon, as the design asks", () => {
    expect(FAMILY_STATUSES).toEqual(["allotted", "partial", "not_allotted", "not_applied", "pending", "lookup_failed", "manual"]);
    expect(FAMILY_STATUSES.map((s) => [s, statusLook(s).tone])).toEqual([["allotted", "gain"], ["partial", "gain"], ["not_allotted", "loss"], ["not_applied", "neutral"], ["pending", "neutral"], ["lookup_failed", "warning"], ["manual", "brand"]]);
    expect(new Set(FAMILY_STATUSES.map((s) => statusLook(s).label)).size).toBe(7);
    expect(statusLook("lookup_failed").label).not.toMatch(/not allotted/i);
    expect(statusLook("not_applied").label).not.toMatch(/not allotted/i);
  });

  it("the server function uses the same status names", () => {
    const server = read("supabase", "functions", "_shared", "allotment.ts");
    const names = /export type UserStatus = ([^;]+);/.exec(server)?.[1] ?? "";
    expect([...names.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]).sort()).toEqual([...FAMILY_STATUSES].sort());
    const stored = /check \(status in \(([^)]+)\)\)/.exec(MIGRATION)?.[1] ?? "";
    expect([...stored.matchAll(/'([a-z_]+)'/g)].map((m) => m[1])).toEqual(["pending", "allotted", "partial", "not_allotted", "not_applied", "not_found", "manual", "error"]);
  });

  it("writes the shares line only when there is something to say", () => {
    expect(sharesLine("allotted", 120, 120)).toBe("120 shares");
    expect(sharesLine("partial", 120, 240)).toBe("120 of 240 shares");
    expect(sharesLine("allotted", 120, null)).toBe("120 shares");
    expect(sharesLine("not_allotted", 0, 240)).toBe("0 of 240 shares");
    expect(sharesLine("not_allotted", 0, null)).toBeNull();
    expect(sharesLine("lookup_failed", 120, 240)).toBeNull();
    expect(sharesLine("pending", null, null)).toBeNull();
    expect(sharesLine("allotted", 0, 0)).toBeNull();
  });

  it("knows which registrars the server may be able to check", () => {
    for (const d of ["mufg", "linkintime", "bigshare", "kfintech", "KFINTECH"]) expect(mayAutoCheck(d)).toBe(true);
    for (const d of ["maashitla", "skyline", "cameo", "", null, undefined]) expect(mayAutoCheck(d)).toBe(false);
  });
});

describe("reading the server's reply", () => {
  it("reads one result per person", () => {
    const parsed = parseFamilyCheck(reply([row(), row({ pan_id: "22222222-0000-4000-8000-000000000002", label: "Mother", relation: "mother", pan_last4: "000C", status: "lookup_failed", shares_allotted: null, shares_applied: null, message: "Could not check right now. Please try again.", can_retry: true, retry_after_seconds: 15 })]));
    expect(parsed?.ipo).toEqual({ id: "11111111-0000-4000-8000-000000000001", name: "Alpha Tools", registrar: "Registrar One", automatic: true, allotmentDate: "2026-11-19", manualUrl: "https://example.test/status" });
    expect(parsed?.results).toHaveLength(2);
    expect(parsed?.results[0]).toEqual({ panId: "22222222-0000-4000-8000-000000000001", applicationId: "33333333-0000-4000-8000-000000000001", label: "Father", relation: "father", panLast4: "000B", status: "allotted", sharesAllotted: 120, sharesApplied: 240, message: "120 shares allotted", lastCheckedAt: "2026-11-20T08:00:00.000Z", canRetry: false, retryAfterSeconds: null, manualUrl: "https://example.test/status" });
    expect(parsed?.results[1].status).toBe("lookup_failed");
    expect(parsed?.results[1].canRetry).toBe(true);
    expect(parsed?.results[1].retryAfterSeconds).toBe(15);
  });

  it("drops a row it cannot read instead of guessing, and never invents a status", () => {
    const parsed = parseFamilyCheck(reply([row({ status: "won" }), row({ pan_last4: "ABCDE1234F" }), row({ label: "" }), null, "x", row({ shares_allotted: "120", manual_url: "javascript:alert(1)", relation: "uncle", can_retry: "yes", retry_after_seconds: -5 })]));
    expect(parsed?.results).toHaveLength(1);
    expect(parsed?.results[0]).toMatchObject({ sharesAllotted: null, manualUrl: null, relation: null, canRetry: false, retryAfterSeconds: null });
  });

  it("gives null for a reply that is not a family check", () => {
    for (const bad of [null, "x", {}, { ok: false, error: "no" }, { ok: true, results: [] }, { ok: true, ipo: { id: "", name: "" }, results: [] }, { ok: true, ipo: { id: "1", name: "A" }, results: "x" }, { ok: true, status: "allotted" }]) {
      expect(parseFamilyCheck(bad)).toBeNull();
    }
  });

  it("matches the field names the server function sends", () => {
    const server = read("supabase", "functions", "_shared", "allotment-run.ts");
    for (const f of ["pan_id", "application_id", "label", "relation", "pan_last4", "status", "shares_allotted", "shares_applied", "message", "last_checked_at", "can_retry", "retry_after_seconds", "manual_url"]) {
      expect(server).toMatch(new RegExp(`^\\s+${f}[:,]`, "m"));
    }
  });

  it("sums the results in one line", () => {
    const s = (statuses: string[]) => summaryLine(statuses.map((status) => ({ status: status as never })));
    expect(s(["allotted", "partial", "not_allotted", "lookup_failed"])).toBe("2 allotted · 1 not allotted · 1 could not be checked");
    expect(s(["not_applied", "pending", "manual"])).toBe("1 no application found · 1 not available yet · 1 to check on the registrar's page");
    expect(s([])).toBe("");
  });
});

describe("failures", () => {
  it("turns server errors into the right message", () => {
    const kind = (message: string, extra: object = {}) => classifyFamilyError({ message, ...extra });
    expect(kind("SIGN_IN_REQUIRED")).toBe("sign_in");
    expect(kind("NOT_AUTHENTICATED")).toBe("sign_in");
    expect(kind("", { status: 403 })).toBe("sign_in");
    expect(kind("CONSENT_REQUIRED")).toBe("consent");
    expect(kind("", { code: "CONSENT_REQUIRED", status: 409 })).toBe("consent");
    expect(kind("PAN_LIMIT")).toBe("limit");
    expect(kind("PAN_RATE_LIMIT")).toBe("rate");
    expect(kind("INVALID_PAN")).toBe("invalid_pan");
    expect(kind("INVALID_LABEL")).toBe("invalid_name");
    expect(kind("", { code: "PAN_NOT_FOUND", status: 404 })).toBe("not_found");
    expect(kind("Could not find the function public.add_pan(p_holder_confirmed, p_label, p_pan, p_relation) in the schema cache", { code: "PGRST202" })).toBe("not_set_up");
    expect(kind("column user_pans.relation does not exist", { code: "42703" })).toBe("not_set_up");
    expect(kind("Network request failed")).toBe("offline");
    expect(kind("anything else")).toBe("failed");
    expect(classifyFamilyError(null)).toBe("failed");
  });

  it("every failure has a sentence that can be shown, and none mentions an internal code", () => {
    for (const text of Object.values(FAILURE_TEXT)) {
      expect(text.length).toBeGreaterThan(20);
      expect(text).not.toMatch(/[A-Z]{3,}_[A-Z]+|PGRST|undefined|null/);
    }
    expect(FAILURE_TEXT.limit).toContain("10");
  });

  it("the database raises the error words the app looks for", () => {
    for (const word of ["SIGN_IN_REQUIRED", "CONSENT_REQUIRED", "PAN_LIMIT", "PAN_RATE_LIMIT", "INVALID_PAN", "INVALID_LABEL", "INVALID_RELATION"]) expect(MIGRATION).toContain(`'${word}'`);
    const fn = read("supabase", "functions", "check-allotments", "index.ts") + read("supabase", "functions", "_shared", "allotment-run.ts");
    for (const code of ["SIGN_IN_REQUIRED", "CONSENT_REQUIRED", "PAN_NOT_FOUND", "IPO_NOT_FOUND", "INVALID_REQUEST"]) expect(fn).toContain(`code: "${code}"`);
  });
});

describe("the screens", () => {
  const dir = [APP, "app", "(tabs)", "(home,watchlist,allotment,profile,business)"];
  const pans = read(...dir, "applications", "pans.tsx");
  const add = read(...dir, "applications", "add.tsx");
  const allotment = read(APP, "app", "(tabs)", "(allotment)", "allotment.tsx");
  const api = read(APP, "features", "applications", "api.ts");

  it("Profile calls it Family Members and keeps both rows", () => {
    const profile = read(APP, "app", "(tabs)", "(profile)", "profile.tsx");
    expect(profile).toContain('title={t("shell.profile.family")}');
    expect(profile).toContain('title={t("shell.profile.checkAllotment")}');
    expect(profile).not.toContain('title="Saved PANs"');
  });

  it("a guest is asked to sign in on every screen that saves or checks", () => {
    for (const src of [pans, add, allotment]) {
      expect(src).toContain("isGuestUser");
      expect(src).toContain("<SignInRequired");
    }
  });

  it("the phone never sends a PAN to check allotment, only the ids of saved members", () => {
    const check = api.slice(api.indexOf("export async function checkFamily"), api.indexOf("export async function renamePan"));
    expect(check).toContain("body: { ipo_id: ipoId, pan_ids: panIds }");
    expect(check).not.toMatch(/p_pan\b|pan:/);
  });

  it("the member list never asks the server for the PAN or its encrypted form", () => {
    expect(api).toContain('const PAN_COLUMNS = "id,label,relation,pan_last4,holder_confirmed,consent_at,created_at";');
    expect(api).not.toMatch(/select\("\*"\)[^;]*user_pans|from\("user_pans"\)\.select\("\*"\)/);
    expect(pans).not.toContain("revealPan");
    expect(add).not.toContain("revealPan");
  });

  it("removing a member asks first", () => {
    expect(pans).toMatch(/Alert\.alert\(t\("allotment\.pans\.removeTitle"\)/);
    expect(pans).toMatch(/style: "destructive"/);
  });

  it("no analytics event carries a PAN", () => {
    for (const src of [pans, add, allotment, read(APP, "features", "applications", "components", "MemberForm.tsx")]) expect(src).not.toMatch(/track\(|trackTool\(/);
  });
});
