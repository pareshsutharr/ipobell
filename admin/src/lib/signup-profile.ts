// What people told us in the app's sign-up questions (public.profiles.onboarding), turned into labels.
// The values are the ones the app saves (app/src/features/onboarding/questions.ts); a test keeps the two in step.

export const BUSINESS_ROLE_LABEL: Record<string, string> = {
  founder: "Founder / Promoter",
  director: "Director",
  cfo: "CFO / Finance head",
  cs: "Company Secretary / Compliance",
  advisor: "Advisor / Consultant",
  other: "Other",
};
export const REVENUE_LABEL: Record<string, string> = { under_10: "Below ₹10 crore", "10_25": "₹10 to 25 crore", "25_100": "₹25 to 100 crore", over_100: "Above ₹100 crore" };
export const TIMELINE_LABEL: Record<string, string> = { within_12m: "Within 12 months", "1_2y": "In 1 to 2 years", over_2y: "After 2 years", exploring: "Just exploring" };
export const EXPERIENCE_LABEL: Record<string, string> = { new: "New to IPOs", some: "Applied a few times", regular: "Apply regularly" };
export const BOARDS_LABEL: Record<string, string> = { both: "Both", mainboard: "Mainboard IPOs", sme: "SME IPOs" };
export const INTEREST_LABEL: Record<string, string> = { new_ipos: "New IPO alerts", gmp: "Expected Premium", subscription: "Live subscription", allotment: "Allotment status", listing: "Listing day" };

export interface SignupRow {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  company: string | null;
  city: string | null;
  role: "business" | "investor" | null;
  isGuest: boolean;
  answeredAt: string | null;
  business: { role: string | null; sector: string | null; revenue: string | null; timeline: string | null; wantsCall: boolean } | null;
  investor: { experience: string | null; boards: string | null; interests: string[] } | null;
}

const str = (v: unknown, max = 200): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const label = (map: Record<string, string>, v: unknown): string | null => (typeof v === "string" && map[v] ? map[v] : null);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** One profile row → what the page shows. Unknown values are left out, never shown raw. */
export function readSignup(row: Record<string, unknown>): SignupRow {
  const ob = obj(row.onboarding) ?? {};
  const b = obj(ob.business);
  const i = obj(ob.investor);
  return {
    id: String(row.id ?? ""),
    name: str(row.display_name, 80),
    email: str(row.email, 120),
    phone: str(row.phone, 20),
    company: str(row.company_name, 120),
    city: str(row.city, 60),
    role: row.role === "business" || row.role === "investor" ? row.role : null,
    isGuest: row.is_anonymous === true,
    answeredAt: str(row.onboarded_at, 40),
    business: b ? { role: label(BUSINESS_ROLE_LABEL, b.business_role), sector: str(b.sector, 60), revenue: label(REVENUE_LABEL, b.revenue), timeline: label(TIMELINE_LABEL, b.timeline), wantsCall: b.wants_call === true } : null,
    investor: i ? { experience: label(EXPERIENCE_LABEL, i.experience), boards: label(BOARDS_LABEL, i.boards), interests: Array.isArray(i.interests) ? i.interests.map((x) => label(INTEREST_LABEL, x)).filter((x): x is string => Boolean(x)) : [] } : null,
  };
}

export function signupError(message: string): string {
  if (/onboarding|onboarded_at|schema cache|42703/i.test(message)) return "Sign-up answers are not set up on the server yet (the database migration has not been applied).";
  return "Couldn't load sign-ups. Please reload.";
}
