import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { BOARDS_LABEL, BUSINESS_ROLE_LABEL, EXPERIENCE_LABEL, INTEREST_LABEL, readSignup, REVENUE_LABEL, signupError, TIMELINE_LABEL } from "../src/lib/signup-profile.ts";

const app = readFileSync(new URL("../../app/src/features/onboarding/questions.ts", import.meta.url), "utf8");
/** The { value, label } pairs of one list in the app's questions file. */
function appList(name: string): Record<string, string> {
  const block = new RegExp(`export const ${name}: Choice\\[\\] = \\[([\\s\\S]*?)\\n\\];`).exec(app)?.[1] ?? "";
  return Object.fromEntries([...block.matchAll(/value: "([^"]+)", label: "([^"]+)"/g)].map((m) => [m[1], m[2]]));
}

test("labels are the same as in the app, for every answer the app can save", () => {
  assert.deepEqual(BUSINESS_ROLE_LABEL, appList("BUSINESS_ROLES"));
  assert.deepEqual(REVENUE_LABEL, appList("REVENUE_BANDS"));
  assert.deepEqual(TIMELINE_LABEL, appList("IPO_TIMELINES"));
  assert.deepEqual(EXPERIENCE_LABEL, appList("EXPERIENCE"));
  assert.deepEqual(BOARDS_LABEL, appList("BOARDS"));
  assert.deepEqual(INTEREST_LABEL, appList("INTERESTS"));
  assert.equal(Object.keys(BUSINESS_ROLE_LABEL).length, 6);
});

test("a business owner's row", () => {
  const r = readSignup({ id: "u1", display_name: "Asha Patel", email: "asha@example.test", phone: "9876500000", company_name: "Shree Industries", city: "Surat", role: "business", is_anonymous: false, onboarded_at: "2026-11-17T10:00:00Z", onboarding: { business: { business_role: "founder", sector: "Textile / Apparel", revenue: "25_100", timeline: "within_12m", wants_call: true } } });
  assert.deepEqual(r.business, { role: "Founder / Promoter", sector: "Textile / Apparel", revenue: "₹25 to 100 crore", timeline: "Within 12 months", wantsCall: true });
  assert.equal(r.investor, null);
  assert.deepEqual([r.name, r.company, r.city, r.phone, r.role, r.isGuest], ["Asha Patel", "Shree Industries", "Surat", "9876500000", "business", false]);
});

test("an investor's row, and a person who answered both ways", () => {
  const r = readSignup({ id: "u2", role: "investor", is_anonymous: true, onboarding: { investor: { experience: "regular", boards: "sme", interests: ["gmp", "allotment", "unknown"] }, business: { business_role: "cfo" } } });
  assert.deepEqual(r.investor, { experience: "Apply regularly", boards: "SME IPOs", interests: ["Expected Premium", "Allotment status"] });
  assert.deepEqual(r.business, { role: "CFO / Finance head", sector: null, revenue: null, timeline: null, wantsCall: false });
  assert.equal(r.isGuest, true);
});

test("unknown or odd values are left out, never shown raw", () => {
  const r = readSignup({ id: "u3", display_name: "  ", onboarding: { business: { business_role: "<script>", revenue: 5, timeline: null, wants_call: "yes" }, investor: "x" } });
  assert.deepEqual(r.business, { role: null, sector: null, revenue: null, timeline: null, wantsCall: false });
  assert.equal(r.investor, null);
  assert.equal(r.name, null);
  assert.deepEqual(readSignup({ onboarding: [] }).business, null);
});

test("the page reads only people who answered, and the menu links to it", () => {
  const page = readFileSync(new URL("../src/app/(dashboard)/signups/page.tsx", import.meta.url), "utf8");
  assert.ok(page.includes('.not("onboarded_at", "is", null)'));
  assert.ok(readFileSync(new URL("../src/components/Sidebar.tsx", import.meta.url), "utf8").includes('href: "/signups"'));
  const sql = readFileSync(new URL("../../supabase/migrations/20261117000700_signup_profile.sql", import.meta.url), "utf8");
  assert.match(sql, /"profiles: admins read" on public\.profiles for select to authenticated using \(public\.is_admin\(\)\)/);
  assert.doesNotMatch(sql, /for (update|insert|delete|all) to authenticated using \(public\.is_admin/);
  assert.match(signupError("column profiles.onboarding does not exist"), /not set up/);
});
