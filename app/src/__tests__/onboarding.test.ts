/// <reference types="node" />
// The sign-up questions: what is asked, what counts as an answer, and what is saved or sent.
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";

import {
  boardFilter, BUSINESS_STEPS, CALL_CONSENT_TEXT, cleanAnswers, cleanPhone, enquiryMessage, enquiryPayload, INVESTOR_STEPS, progress, SECTORS, stepAnswered, stepProblem, stepsFor,
} from "@/features/onboarding/questions";
import { SECTOR_PE } from "@/features/business/tools";
import { en } from "@/lib/i18n/en";

const SRC = join(__dirname, "..");
const read = (...p: string[]) => readFileSync(join(SRC, ...p), "utf8");
const full = { business_role: "founder", company_name: "Shree Industries Pvt Ltd", city: "Surat", sector: "Textile / Apparel", revenue: "25_100", timeline: "within_12m", name: "Asha Patel", phone: "98765 00000", wants_call: true };

describe("the questions", () => {
  it("starts with the name, and ends with industries and alert switches", () => {
    expect(BUSINESS_STEPS.map((s) => s.key)).toEqual(["name", "business_role", "company", "sector", "follow", "revenue", "timeline", "alerts", "contact"]);
    expect(INVESTOR_STEPS.map((s) => s.key)).toEqual(["name", "experience", "boards", "interests", "follow", "alerts"]);
    expect(stepsFor("business")).toBe(BUSINESS_STEPS);
    expect(stepsFor("investor")).toBe(INVESTOR_STEPS);
  });

  it("every step has a title, a line of help, and choices where it is a choice", () => {
    for (const s of [...BUSINESS_STEPS, ...INVESTOR_STEPS]) {
      expect(s.title.length).toBeGreaterThan(10);
      expect(s.help.length).toBeGreaterThan(5);
      if (s.kind === "single" || s.kind === "multi") {
        expect(s.choices!.length).toBeGreaterThanOrEqual(3);
        expect(new Set(s.choices!.map((c) => c.value)).size).toBe(s.choices!.length);
      }
    }
  });

  it("offers the same sectors as the business tools", () => {
    expect(SECTORS.map((s) => s.value)).toEqual(SECTOR_PE.map((s) => s.sector));
  });

  it("asks an investor only for a name, never a phone or any contact detail", () => {
    for (const s of INVESTOR_STEPS) expect(["single", "multi", "name", "alerts"]).toContain(s.kind);
    expect(cleanAnswers("investor", { name: "X", phone: "9876500000", experience: "new" })).toEqual({ experience: "new" });
    expect(cleanAnswers("investor", { name: "Asha", phone: "9876500000", company_name: "Shree" })).toEqual({ name: "Asha" });
  });

  it("offers a CA as their own role, and other industries without 'Other'", () => {
    expect(BUSINESS_STEPS.find((s) => s.key === "business_role")!.choices!.map((c) => c.value)).toContain("ca");
    expect(BUSINESS_STEPS.find((s) => s.key === "follow")!.choices!.map((c) => c.value)).not.toContain("Other");
  });

  it("keeps only known industries and alert switches", () => {
    const a = cleanAnswers("business", { follow: ["Renewable Energy", "Moon mining", "Other"], alerts: { news: false, listing: true, junk: true, new_ipo: "yes" } });
    expect(a.follow).toEqual(["Renewable Energy"]);
    expect(a.alerts).toEqual({ listing: true, news: false });
    expect(cleanAnswers("business", { follow: [], alerts: {} })).toEqual({});
  });
});

describe("answers", () => {
  it("keeps valid answers and tidies text and the phone number", () => {
    expect(cleanAnswers("business", { ...full, company_name: "  Shree   Industries Pvt Ltd ", phone: "+91 98765-00000" })).toEqual({ ...full, phone: "9876500000" });
    expect(cleanAnswers("investor", { experience: "regular", boards: "sme", interests: ["listing", "gmp", "gmp", "nope"] })).toEqual({ experience: "regular", boards: "sme", interests: ["gmp", "listing"] });
  });

  it("drops anything it does not know, and the other role's answers", () => {
    expect(cleanAnswers("business", { business_role: "king", sector: "Mining", revenue: 5, timeline: null, company_name: "A", city: "x", name: "B", phone: "12345", wants_call: true, experience: "new" })).toEqual({});
    expect(cleanAnswers("investor", { business_role: "founder", experience: "expert", boards: ["sme"], interests: "gmp" })).toEqual({});
    for (const bad of [null, undefined, "x", 5, []]) expect(cleanAnswers("business", bad)).toEqual({});
  });

  it("a call is recorded only with a valid mobile number", () => {
    expect(cleanAnswers("business", { wants_call: true }).wants_call).toBeUndefined();
    expect(cleanAnswers("business", { wants_call: true, phone: "12345" }).wants_call).toBeUndefined();
    expect(cleanAnswers("business", { wants_call: "yes", phone: "9876500000" }).wants_call).toBeUndefined();
    expect(cleanAnswers("business", { wants_call: true, phone: "9876500000" }).wants_call).toBe(true);
  });

  it("reads Indian mobile numbers in the usual ways they are typed", () => {
    for (const ok of ["9876500000", "98765 00000", "+91 98765 00000", "919876500000", "09876500000", "98765-00000"]) expect(cleanPhone(ok)).toBe("9876500000");
    for (const bad of ["", "12345", "1234567890", "5876500000", "98765000001", "abcdefghij", null, 9876500000]) expect(cleanPhone(bad)).toBeUndefined();
  });
});

describe("moving through the steps", () => {
  const step = (key: string) => [...BUSINESS_STEPS, ...INVESTOR_STEPS].find((s) => s.key === key)!;

  it("a name of two letters is needed; industries and alerts can be left as they are", () => {
    expect(stepProblem(step("name"), {})).toMatch(/name/);
    expect(stepProblem(step("name"), { name: " A " })).toMatch(/name/);
    expect(stepProblem(step("name"), { name: "Raj" })).toBeNull();
    expect(stepProblem(step("follow"), {})).toBeNull();
    expect(stepProblem(step("alerts"), {})).toBeNull();
  });

  it("a choice is needed to continue", () => {
    expect(stepProblem(step("business_role"), {})).toBe("Choose one to continue.");
    expect(stepProblem(step("business_role"), { business_role: "king" })).toBe("Choose one to continue.");
    expect(stepProblem(step("business_role"), { business_role: "cfo" })).toBeNull();
    expect(stepProblem(step("interests"), { interests: [] })).toBe("Choose at least one.");
    expect(stepProblem(step("interests"), { interests: ["gmp"] })).toBeNull();
  });

  it("the company name is needed; the city is not", () => {
    expect(stepProblem(step("company"), {})).toBe("Enter your company's name.");
    expect(stepProblem(step("company"), { company_name: " A " })).toBe("Enter your company's name.");
    expect(stepProblem(step("company"), { company_name: "Shree Industries" })).toBeNull();
  });

  it("contact details are optional, but a typed number must be right and a call needs a number", () => {
    expect(stepProblem(step("contact"), {})).toBeNull();
    expect(stepProblem(step("contact"), { phone: "" })).toBeNull();
    expect(stepProblem(step("contact"), { phone: "12345" })).toMatch(/10-digit/);
    expect(stepProblem(step("contact"), { wants_call: true })).toMatch(/Add your mobile number/);
    expect(stepProblem(step("contact"), { wants_call: true, phone: "9876500000" })).toBeNull();
  });

  it("counts progress without the optional steps (name, industries, alerts, contact)", () => {
    expect(progress("business", {})).toEqual({ answered: 0, total: 5, complete: false });
    expect(progress("business", cleanAnswers("business", { business_role: "cfo", company_name: "Shree Industries" }))).toEqual({ answered: 2, total: 5, complete: false });
    expect(progress("business", cleanAnswers("business", { ...full, phone: undefined, wants_call: false }))).toEqual({ answered: 5, total: 5, complete: true });
    expect(progress("investor", cleanAnswers("investor", { experience: "new", boards: "both", interests: ["gmp"] }))).toEqual({ answered: 3, total: 3, complete: true });
    expect(stepAnswered(step("contact"), {})).toBe(true);
  });
});

describe("what is sent to the team", () => {
  it("writes the enquiry in plain labels", () => {
    const a = cleanAnswers("business", full);
    expect(enquiryPayload(a)).toEqual({ Tool: "Sign-up profile", Role: "Founder / Promoter", Company: "Shree Industries Pvt Ltd", City: "Surat", Sector: "Textile / Apparel", Revenue: "₹25 to 100 crore", "IPO plan": "Within 12 months" });
    expect(enquiryMessage(a)).toBe("Asked for a call during sign-up | Founder / Promoter | Shree Industries Pvt Ltd | Surat | Textile / Apparel | ₹25 to 100 crore | Within 12 months");
    expect(enquiryPayload({})).toEqual({ Tool: "Sign-up profile" });
  });

  it("an enquiry is sent only when the person ticked the box", () => {
    const screen = read("app", "onboarding.tsx");
    expect(screen).toContain('if (role === "business" && answers.wants_call && answers.phone) {');
    expect(screen.match(/submitLead\(/g)).toHaveLength(1);
    expect(screen).toContain('{t("shell.onb.callConsent")}');
    expect(en["shell.onb.callConsent"]).toBe(CALL_CONSENT_TEXT);
    expect(CALL_CONSENT_TEXT).toMatch(/call me/);
  });

  it("the investor's choice of boards becomes the alert filter", () => {
    expect(boardFilter("mainboard")).toBe("mainboard");
    expect(boardFilter("sme")).toBe("sme");
    expect(boardFilter("both")).toBeNull();
    expect(boardFilter(undefined)).toBeNull();
  });
});

describe("the flow", () => {
  it("choosing a role leads to the questions the first time, and they can be skipped", () => {
    const choose = read("app", "choose-role.tsx");
    expect(choose).toContain('router.replace({ pathname: "/onboarding", params: { role } });');
    expect(choose).toContain("if (!answered?.done) {");
    const screen = read("app", "onboarding.tsx");
    expect(screen).toContain('accessibilityLabel={t("shell.onb.skipForNow")}');
    expect(screen).toContain('router.replace(role === "business" ? "/my-business" : "/");');
    expect(read("app", "_layout.tsx")).toContain('<Stack.Screen name="onboarding" />');
  });

  it("the answers can be changed later from Profile, and a business owner is reminded on Get Listed", () => {
    expect(read("app", "(tabs)", "(profile)", "profile.tsx")).toContain('title={t("shell.profile.yourDetails")}');
    expect(read("app", "(tabs)", "(business)", "business.tsx")).toContain("<BusinessProfilePrompt />");
  });

  it("analytics events carry the role and the step, never what was typed", () => {
    const screen = read("app", "onboarding.tsx");
    const calls = [...screen.matchAll(/track\(([^,]+), \{([^}]*)\}/g)].map((m) => [m[1], m[2]]);
    expect(calls).toHaveLength(4);
    const names = calls.map((c) => c[0]).join(" ");
    for (const event of ["onboarding_start", "onboarding_step", "onboarding_complete", "onboarding_skip", "lead_submit"]) expect(names).toContain(event);
    for (const [, props] of calls) expect(props).not.toMatch(/\bphone:|\bname:|company|city|draft\./); // has_phone is a yes/no flag, not the number
  });

  it("the answers are kept per account and each role keeps its own block on the profile", () => {
    const store = read("features", "onboarding", "store.ts");
    expect(store).toContain("`ipobell.onboarding.v1:${userId ?? \"none\"}`");
    expect(store).toContain("const onboarding = { ...existing, [role]: rest };");
    const sql = readFileSync(join(SRC, "..", "..", "supabase", "migrations", "20261117000700_signup_profile.sql"), "utf8");
    expect(sql).toContain("add column if not exists onboarding jsonb not null default '{}'::jsonb");
    expect(sql).not.toMatch(/drop column|delete from|truncate/i);
  });
});
