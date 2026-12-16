// The short setup after sign-up: what is asked of a business owner and of an investor,
// how answers are checked, and what is saved. Pure: no network, no storage.
import { SECTOR_PE } from "@/features/business/tools";

export type OnboardingRole = "investor" | "business";

export interface Choice {
  value: string;
  label: string;
  hint?: string;
}

// ---------------------------------------------------------------------------------------------------------
// Business owner
// ---------------------------------------------------------------------------------------------------------
export const BUSINESS_ROLES: Choice[] = [
  { value: "founder", label: "Founder / Promoter" },
  { value: "director", label: "Director" },
  { value: "cfo", label: "CFO / Finance head" },
  { value: "ca", label: "Chartered Accountant (CA)", hint: "For my own firm or my clients" },
  { value: "cs", label: "Company Secretary / Compliance" },
  { value: "advisor", label: "Advisor / Consultant", hint: "Merchant banker, consultant" },
  { value: "other", label: "Other" },
];

/** The same sector names the business tools and the admin panel use. */
export const SECTORS: Choice[] = SECTOR_PE.map((s) => ({ value: s.sector, label: s.sector }));

export const REVENUE_BANDS: Choice[] = [
  { value: "under_10", label: "Below ₹10 crore" },
  { value: "10_25", label: "₹10 to 25 crore" },
  { value: "25_100", label: "₹25 to 100 crore" },
  { value: "over_100", label: "Above ₹100 crore" },
];

export const IPO_TIMELINES: Choice[] = [
  { value: "within_12m", label: "Within 12 months" },
  { value: "1_2y", label: "In 1 to 2 years" },
  { value: "over_2y", label: "After 2 years" },
  { value: "exploring", label: "Just exploring", hint: "No plan yet, learning how it works" },
];

// ---------------------------------------------------------------------------------------------------------
// Investor
// ---------------------------------------------------------------------------------------------------------
export const EXPERIENCE: Choice[] = [
  { value: "new", label: "New to IPOs", hint: "Have not applied yet" },
  { value: "some", label: "Applied a few times" },
  { value: "regular", label: "Apply regularly" },
];

export const BOARDS: Choice[] = [
  { value: "both", label: "Both", hint: "Mainboard and SME" },
  { value: "mainboard", label: "Mainboard IPOs" },
  { value: "sme", label: "SME IPOs" },
];

export const INTERESTS: Choice[] = [
  { value: "new_ipos", label: "New IPO alerts" },
  { value: "gmp", label: "Expected Premium" },
  { value: "subscription", label: "Live subscription" },
  { value: "allotment", label: "Allotment status", hint: "For me and my family" },
  { value: "listing", label: "Listing day" },
];

// ---------------------------------------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------------------------------------
// ---------------------------------------------------------------------------------------------------------
// Alerts: switched on or off one by one during the setup; each maps to the notification settings
// ---------------------------------------------------------------------------------------------------------
export type AlertKey = "new_ipo" | "open_close" | "listing" | "allotment" | "news";

export const ALERTS: { key: AlertKey; label: string; hint: string; icon: string }[] = [
  { key: "new_ipo", label: "New IPOs in my industries", hint: "The day a company files or announces dates", icon: "rocket-outline" },
  { key: "open_close", label: "Opens and closing reminders", hint: "Morning of opening, and the last day", icon: "alarm-outline" },
  { key: "listing", label: "Listing day results", hint: "How it opened against the issue price", icon: "trending-up-outline" },
  { key: "allotment", label: "Allotment and refunds", hint: "When results are out for my applications", icon: "ribbon-outline" },
  { key: "news", label: "Daily industry news", hint: "One short note with the top stories", icon: "newspaper-outline" },
];

/** What is on before the person touches anything. An owner rarely applies, so allotment starts off for them. */
export function defaultAlerts(role: OnboardingRole): Record<AlertKey, boolean> {
  return { new_ipo: true, open_close: true, listing: true, allotment: role === "investor", news: true };
}

export type StepKey = "name" | "business_role" | "company" | "sector" | "follow" | "revenue" | "timeline" | "alerts" | "contact" | "experience" | "boards" | "interests";

export interface Step {
  key: StepKey;
  kind: "single" | "multi" | "company" | "contact" | "name" | "alerts";
  title: string;
  help: string;
  choices?: Choice[];
}

const NAME_STEP: Step = { key: "name", kind: "name", title: "First, what should we call you?", help: "Your morning brief and dashboard will greet you by name." };
const FOLLOW_STEP: Step = { key: "follow", kind: "multi", title: "Which other industries do you track?", help: "Optional. For clients, suppliers or competitors. Your news and alerts cover these too.", choices: SECTORS.filter((c) => c.value !== "Other") };
const ALERTS_STEP: Step = { key: "alerts", kind: "alerts", title: "What should we tell you about?", help: "Turn each one on or off. You can change them any time in Notifications." };

export const BUSINESS_STEPS: Step[] = [
  NAME_STEP,
  { key: "business_role", kind: "single", title: "What is your role in the company?", help: "So we show what matters to you.", choices: BUSINESS_ROLES },
  { key: "company", kind: "company", title: "Tell us about your company", help: "The name and where it is based." },
  { key: "sector", kind: "single", title: "Which industry is your company in?", help: "Your KPI dashboard, news and listed peers are built around it.", choices: SECTORS },
  FOLLOW_STEP,
  { key: "revenue", kind: "single", title: "What was last year's revenue?", help: "A range is enough. It helps us judge which exchange platform may fit.", choices: REVENUE_BANDS },
  { key: "timeline", kind: "single", title: "When are you thinking of an IPO?", help: "There is no wrong answer.", choices: IPO_TIMELINES },
  ALERTS_STEP,
  { key: "contact", kind: "contact", title: "How can we reach you?", help: "Optional. Leave it empty if you only want to use the app." },
];

export const INVESTOR_STEPS: Step[] = [
  NAME_STEP,
  { key: "experience", kind: "single", title: "How much have you invested in IPOs?", help: "So we explain as much, or as little, as you need.", choices: EXPERIENCE },
  { key: "boards", kind: "single", title: "Which IPOs do you follow?", help: "Your alerts are set to match. You can change this any time in Notifications.", choices: BOARDS },
  { key: "interests", kind: "multi", title: "What do you want from the app?", help: "Choose all that apply.", choices: INTERESTS },
  FOLLOW_STEP,
  ALERTS_STEP,
];

/** Steps that can be left empty: they never count towards "setup complete". */
export const OPTIONAL_STEPS: StepKey[] = ["name", "follow", "alerts", "contact"];

export function stepsFor(role: OnboardingRole): Step[] {
  return role === "business" ? BUSINESS_STEPS : INVESTOR_STEPS;
}

// ---------------------------------------------------------------------------------------------------------
// Answers
// ---------------------------------------------------------------------------------------------------------
export interface Answers {
  business_role?: string;
  company_name?: string;
  city?: string;
  sector?: string;
  revenue?: string;
  timeline?: string;
  name?: string;
  phone?: string;
  /** The person asked to be called about their IPO plans. Only then is an enquiry sent to the team. */
  wants_call?: boolean;
  experience?: string;
  boards?: string;
  interests?: string[];
  /** Other industries the person tracks (sector names), besides their own. */
  follow?: string[];
  /** Each alert the person turned on or off. Missing keys use defaultAlerts. */
  alerts?: Partial<Record<AlertKey, boolean>>;
}

const has = (list: Choice[], v: unknown): v is string => typeof v === "string" && list.some((c) => c.value === v);
const text = (v: unknown, max: number): string | undefined => {
  if (typeof v !== "string") return undefined;
  const s = v.replace(/\s+/g, " ").trim();
  return s ? s.slice(0, max) : undefined;
};

/** Digits of an Indian mobile number, without the country code. undefined if it is not one. */
export function cleanPhone(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  let d = v.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : undefined;
}

/** Keep only answers that are valid for the role. Anything else (unknown values, the other role's answers) is dropped. */
export function cleanAnswers(role: OnboardingRole, raw: unknown): Answers {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: Answers = {};
  const name = text(r.name, 80);
  if (name && name.length >= 2) out.name = name;
  if (Array.isArray(r.follow)) {
    const picked = FOLLOW_STEP.choices!.map((c) => c.value).filter((v) => (r.follow as unknown[]).includes(v));
    if (picked.length) out.follow = picked;
  }
  if (r.alerts && typeof r.alerts === "object" && !Array.isArray(r.alerts)) {
    const a = r.alerts as Record<string, unknown>;
    const picked: Partial<Record<AlertKey, boolean>> = {};
    for (const { key } of ALERTS) if (typeof a[key] === "boolean") picked[key] = a[key] as boolean;
    if (Object.keys(picked).length) out.alerts = picked;
  }
  if (role === "business") {
    if (has(BUSINESS_ROLES, r.business_role)) out.business_role = r.business_role;
    const company = text(r.company_name, 120);
    if (company && company.length >= 2) out.company_name = company;
    const city = text(r.city, 60);
    if (city && city.length >= 2) out.city = city;
    if (has(SECTORS, r.sector)) out.sector = r.sector;
    if (has(REVENUE_BANDS, r.revenue)) out.revenue = r.revenue;
    if (has(IPO_TIMELINES, r.timeline)) out.timeline = r.timeline;
    const phone = cleanPhone(r.phone);
    if (phone) out.phone = phone;
    if (r.wants_call === true && phone) out.wants_call = true;
  } else {
    if (has(EXPERIENCE, r.experience)) out.experience = r.experience;
    if (has(BOARDS, r.boards)) out.boards = r.boards;
    if (Array.isArray(r.interests)) {
      const picked = INTERESTS.map((c) => c.value).filter((v) => (r.interests as unknown[]).includes(v));
      if (picked.length) out.interests = picked;
    }
  }
  return out;
}

/** Whether a step has an answer (the contact step is optional, so it is always "answered"). */
export function stepAnswered(step: Step, a: Answers): boolean {
  switch (step.key) {
    case "company":
      return Boolean(a.company_name);
    case "contact":
    case "alerts":
    case "follow":
      return true;
    case "interests":
      return Boolean(a.interests?.length);
    default:
      return Boolean(a[step.key as keyof Answers]);
  }
}

export type StepProblem = "name" | "company_name" | "phone" | "call_needs_phone" | "choose_many" | "choose_one";

const PROBLEM_TEXT: Record<StepProblem, string> = {
  name: "Enter your name, at least two letters.",
  company_name: "Enter your company's name.",
  phone: "Enter a 10-digit mobile number, or leave it empty.",
  call_needs_phone: "Add your mobile number so we can call you, or untick the box.",
  choose_many: "Choose at least one.",
  choose_one: "Choose one to continue.",
};

/** What stops this step from being left; null if it can be left. The screen words it in the person's language. */
export function stepProblemCode(step: Step, draft: Record<string, unknown>): StepProblem | null {
  if (step.key === "name") {
    const name = text(draft.name, 80);
    return name && name.length >= 2 ? null : "name";
  }
  if (step.key === "alerts" || step.key === "follow") return null;
  if (step.key === "company") {
    const name = text(draft.company_name, 120);
    if (!name || name.length < 2) return "company_name";
    return null;
  }
  if (step.key === "contact") {
    const typed = typeof draft.phone === "string" && draft.phone.trim().length > 0;
    if (typed && !cleanPhone(draft.phone)) return "phone";
    if (draft.wants_call === true && !cleanPhone(draft.phone)) return "call_needs_phone";
    return null;
  }
  if (step.kind === "multi") return Array.isArray(draft[step.key]) && (draft[step.key] as unknown[]).length ? null : "choose_many";
  return has(step.choices ?? [], draft[step.key]) ? null : "choose_one";
}

/** What stops this step from being left, as an English sentence; null if it can be left. */
export function stepProblem(step: Step, draft: Record<string, unknown>): string | null {
  const code = stepProblemCode(step, draft);
  return code ? PROBLEM_TEXT[code] : null;
}

/** How many of the role's questions are answered, and whether the setup counts as done. */
export function progress(role: OnboardingRole, a: Answers): { answered: number; total: number; complete: boolean } {
  const steps = stepsFor(role).filter((s) => !OPTIONAL_STEPS.includes(s.key));
  const answered = steps.filter((s) => stepAnswered(s, a)).length;
  return { answered, total: steps.length, complete: answered === steps.length };
}

export function labelOf(list: Choice[], value: string | undefined): string | null {
  return list.find((c) => c.value === value)?.label ?? null;
}

/** The enquiry sent to the team when a business owner asks for a call. Human-readable keys, as in the other tools. */
export function enquiryPayload(a: Answers): Record<string, string> {
  const out: Record<string, string> = { Tool: "Sign-up profile" };
  const add = (k: string, v: string | null | undefined) => {
    if (v) out[k] = v;
  };
  add("Role", labelOf(BUSINESS_ROLES, a.business_role));
  add("Company", a.company_name);
  add("City", a.city);
  add("Sector", a.sector);
  add("Revenue", labelOf(REVENUE_BANDS, a.revenue));
  add("IPO plan", labelOf(IPO_TIMELINES, a.timeline));
  return out;
}

export function enquiryMessage(a: Answers): string {
  const bits = [labelOf(BUSINESS_ROLES, a.business_role), a.company_name, a.city, a.sector, labelOf(REVENUE_BANDS, a.revenue), labelOf(IPO_TIMELINES, a.timeline)].filter(Boolean);
  return `Asked for a call during sign-up | ${bits.join(" | ")}`;
}

/** Notification board filter for the investor's choice: null = both boards. */
export function boardFilter(boards: string | undefined): "mainboard" | "sme" | null {
  return boards === "mainboard" || boards === "sme" ? boards : null;
}

export const CALL_CONSENT_TEXT = "I would like the Be IPO Ready team to call me about my company's IPO plans.";
export const CONTACT_NOTE = "Your number is used only by the Be IPO Ready advisory team. It is never sold or shown to anyone else.";
