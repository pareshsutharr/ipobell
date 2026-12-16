// Instant answers in the IPO chat (pure, unit-tested). Factual questions about price, dates, subscription and the
// registrar are answered at once from the IPO data the app already holds, as a card with exact figures: no AI call,
// no wait, nothing counted against the daily limit, nothing that can be invented. Anything else (business, risks,
// use of money, promoters…) still goes to the AI, which reads the offer document.
import { dateLong, dateShort, crore, inr, times } from "@/lib/format";
import { enT } from "@/features/ipos/ask";
import { retailMinimum } from "@/features/ipos/lots";
import type { Ipo } from "@/features/ipos/types";
import type { Translate, TranslationKey } from "@/lib/i18n";

export type InstantKind = "price" | "dates" | "subscription" | "registrar";

export interface InstantRow {
  label: string;
  value: string;
  /** The figure the question is really about; drawn larger. */
  strong?: boolean;
}

export interface TimelineStep {
  label: string;
  date: string;
  /** done = in the past, now = today, next = the first one still to come */
  state: "done" | "now" | "next" | "later";
}

export interface InstantCard {
  kind: InstantKind;
  title: string;
  /** One plain sentence on top of the card. */
  lead: string;
  rows: InstantRow[];
  timeline?: TimelineStep[];
  /** Small print under the card, e.g. when the figures were last updated. */
  note?: string;
}

/** Questions that only want a figure. "Why", "should", "good" and the like go to the AI (and its advice rules). */
const OPINION = /\b(why|should|good|bad|worth|safe|expensive|cheap|overpriced|undervalued|apply or|buy|avoid|recommend|gmp|grey)\b/i;
const MATCHERS: [InstantKind, RegExp][] = [
  ["subscription", /\b(subscri\w*|oversubscri\w*|demand|times|how many bids|bid(s|ding)? (status|so far))\b/i],
  ["dates", /\b(dates?|when|timeline|schedule|open(s|ing)?|clos(e|es|ing)|allot(ment|ted)?|listing day|list(s|ed)? on|refund|credit|demat)\b/i],
  ["price", /\b(price( band)?|lot( size)?|minimum|min(imum)? (investment|amount|application)|how much (money|to invest|do i need)|face value|issue size|cost of one lot)\b/i],
  ["registrar", /\b(registrar|lead manager|book running|brlm|merchant banker)\b/i],
];

export function instantKind(question: string): InstantKind | null {
  const q = question.trim();
  if (!q || OPINION.test(q)) return null;
  for (const [kind, re] of MATCHERS) if (re.test(q)) return kind;
  return null;
}

const name = (ipo: Pick<Ipo, "display_name" | "name">) => ipo.display_name ?? ipo.name;
const boardLabel = (b: Ipo["board"], t: Translate) => t(b === "sme" ? "home.sme" : "home.mainboard");

function priceCard(ipo: Ipo, t: Translate): InstantCard | null {
  // The feed writes the band as "95-100".
  const band = ipo.price_band
    ? `₹${ipo.price_band.replace(/^₹\s*/, "").replace(/\s*-\s*/, " – ₹")}`
    : ipo.price_min && ipo.price_max
      ? `${inr(ipo.price_min)} – ${inr(ipo.price_max)}`
      : ipo.issue_price
        ? inr(ipo.issue_price)
        : null;
  const min = retailMinimum(ipo);
  if (!band && !min && !ipo.lot_size) return null;
  const rows: InstantRow[] = [];
  if (band) rows.push({ label: t("ipoDetail.card.priceBand"), value: band, strong: true });
  if (ipo.lot_size) rows.push({ label: t("ipoDetail.hero.lotSize"), value: t("ipoDetail.shares", { n: ipo.lot_size.toLocaleString("en-IN") }) });
  if (min) rows.push({ label: t("ipoDetail.card.minApply"), value: t(min.lots === 1 ? "ipoDetail.card.amountLot" : "ipoDetail.card.amountLots", { amount: inr(Math.round(min.amount)), n: min.lots }), strong: true });
  const retailMax = (ipo.lot_calculator ?? []).find((x) => /retail/i.test(x.label) && /max/i.test(x.label) && x.amount > 0);
  if (retailMax) rows.push({ label: t("ipoDetail.card.retailMax"), value: t("ipoDetail.card.amountLots", { amount: inr(Math.round(retailMax.amount)), n: retailMax.lots }) });
  if (ipo.issue_size_cr) rows.push({ label: t("ipoDetail.hero.issueSize"), value: crore(ipo.issue_size_cr) });
  if (ipo.sale_type) rows.push({ label: t("ipoDetail.card.saleType"), value: ipo.sale_type });
  if (ipo.face_value) rows.push({ label: t("ipoDetail.issue.faceValue"), value: t("ipoDetail.card.perShare", { v: inr(ipo.face_value) }) });
  rows.push({ label: t("ipoDetail.card.board"), value: boardLabel(ipo.board, t) });
  const lead = min
    ? t(min.lots === 1 ? "ipoDetail.card.priceLeadOne" : "ipoDetail.card.priceLeadMany", { name: name(ipo), amount: inr(Math.round(min.amount)), lots: min.lots, shares: min.shares.toLocaleString("en-IN") })
    : t("ipoDetail.card.priceLeadPlain", { name: name(ipo) });
  return { kind: "price", title: t("ipoDetail.card.priceTitle"), lead, rows, note: min && !min.fromIssue ? t("ipoDetail.card.priceNote") : undefined };
}

type DateStep = "open" | "close" | "allotment" | "refund" | "demat" | "listing";

function datesCard(ipo: Ipo, today: string, t: Translate): InstantCard | null {
  const raw: [DateStep, string | null][] = [
    ["open", ipo.open_date],
    ["close", ipo.close_date],
    ["allotment", ipo.allotment_date],
    ["refund", ipo.refund_date],
    ["demat", ipo.credit_to_demat_date],
    ["listing", ipo.listing_date],
  ];
  const known = raw.filter((r): r is [DateStep, string] => Boolean(r[1]));
  if (!known.length) return null;
  let nextSet = false;
  const timeline: TimelineStep[] = known.map(([step, date]) => {
    const label = t(`ipoDetail.card.step.${step}`);
    let state: TimelineStep["state"] = date < today ? "done" : date === today ? "now" : "later";
    if (state === "now") nextSet = true;
    if (state === "later" && !nextSet) {
      state = "next";
      nextSet = true;
    }
    return { label, date: dateShort(date), state };
  });
  const upcoming = known.find(([, d]) => d >= today);
  const lead = upcoming
    ? t(`ipoDetail.card.${upcoming[1] === today ? "today" : "next"}.${upcoming[0]}`, { date: dateLong(upcoming[1]) })
    : ipo.listing_date
      ? t("ipoDetail.card.listedOn", { name: name(ipo), date: dateLong(ipo.listing_date) })
      : t("ipoDetail.card.allPassed", { name: name(ipo) });
  return { kind: "dates", title: t("ipoDetail.card.datesTitle"), lead, rows: [], timeline, note: ipo.dates_tba ? t("ipoDetail.card.datesNote") : undefined };
}

function subscriptionCard(ipo: Ipo, today: string, t: Translate): InstantCard | null {
  const parts: [string, number | null][] = [
    [t("ipoDetail.card.overall"), ipo.sub_total],
    [t("ipoDetail.card.qib"), ipo.sub_qib],
    ["NII (HNI)", ipo.sub_nii],
    [t("ipoDetail.sub.retail"), ipo.sub_retail],
    [t("ipoDetail.card.employees"), ipo.sub_employee],
  ];
  const overallFirst = typeof ipo.sub_total === "number";
  const known = parts.filter((p): p is [string, number] => typeof p[1] === "number");
  if (!known.length) {
    if (ipo.open_date && ipo.open_date > today) {
      return { kind: "subscription", title: t("ipoDetail.sub.title"), lead: t("ipoDetail.card.subNotStarted", { date: dateLong(ipo.open_date) }), rows: [] };
    }
    return null;
  }
  const rows = known.map(([label, v], i) => ({ label, value: times(v), strong: i === 0 && overallFirst }));
  const total = ipo.sub_total;
  const lead =
    total === null
      ? t("ipoDetail.card.subByGroup", { name: name(ipo) })
      : total < 1
        ? t("ipoDetail.card.subCover", { pct: Math.round(total * 100) })
        : t(ipo.status === "open" ? "ipoDetail.card.subTimesOpen" : "ipoDetail.card.subTimes", { times: times(total) });
  return { kind: "subscription", title: t("ipoDetail.card.subTitle"), lead, rows, note: ipo.sub_updated_at ? t("ipoDetail.card.subNoteUpdated", { date: dateShort(ipo.sub_updated_at.slice(0, 10)) }) : t("ipoDetail.card.subNote") };
}

function registrarCard(ipo: Ipo, t: Translate): InstantCard | null {
  const leads = (ipo.lead_managers ?? []).map((l) => l.name).filter((n): n is string => Boolean(n));
  if (!ipo.registrar?.name && !leads.length) return null;
  const rows: InstantRow[] = [];
  if (ipo.registrar?.name) rows.push({ label: t("ipoDetail.registrar"), value: ipo.registrar.name, strong: true });
  leads.slice(0, 4).forEach((l, i) => rows.push({ label: i === 0 ? t(leads.length > 1 ? "ipoDetail.inter.leads" : "ipoDetail.inter.lead") : "", value: l }));
  const lead = ipo.registrar?.name ? t("ipoDetail.card.regLead", { name: ipo.registrar.name }) : t("ipoDetail.card.regLeadPlain");
  return { kind: "registrar", title: t("ipoDetail.card.regTitle"), lead, rows };
}

/** The card for a factual question, or null to send the question to the AI. Matches the English question text. */
export function instantAnswer(ipo: Ipo, question: string, today: string, t: Translate = enT): InstantCard | null {
  const kind = instantKind(question);
  if (kind === "price") return priceCard(ipo, t);
  if (kind === "dates") return datesCard(ipo, today, t);
  if (kind === "subscription") return subscriptionCard(ipo, today, t);
  if (kind === "registrar") return registrarCard(ipo, t);
  return null;
}

export const SUBSCRIPTION_QUESTION = "How many times is it subscribed?";

export interface PromptGroup {
  key: "basics" | "dates" | "business" | "money" | "numbers" | "risks";
  /** English; the screen shows groupLabel(key, t). */
  label: string;
  icon: "pricetag-outline" | "calendar-outline" | "business-outline" | "wallet-outline" | "warning-outline" | "trending-up-outline";
  questions: string[];
}

/** The guided prompts on the empty chat, grouped like the IPO page. */
export const PROMPT_GROUPS: PromptGroup[] = [
  { key: "basics", label: "Price & lots", icon: "pricetag-outline", questions: ["What is the price band and minimum investment?", "How are shares reserved for each investor type?"] },
  { key: "dates", label: "Dates & status", icon: "calendar-outline", questions: ["What are the important dates?", SUBSCRIPTION_QUESTION] },
  { key: "business", label: "The business", icon: "business-outline", questions: ["What does the company do?", "What are the company's strengths?", "Who are the promoters?"] },
  { key: "money", label: "Use of money", icon: "wallet-outline", questions: ["Where will the money be used?", "Is it a fresh issue or an offer for sale?"] },
  { key: "numbers", label: "Financials", icon: "trending-up-outline", questions: ["How have revenue and profit changed?", "How much debt does the company have?"] },
  { key: "risks", label: "Risks", icon: "warning-outline", questions: ["What are the main risks?", "Who is the registrar and lead manager?"] },
];

const ALL_PROMPTS = PROMPT_GROUPS.flatMap((g) => g.questions);
const RELATED: Record<string, string[]> = {
  basics: ["What are the important dates?", SUBSCRIPTION_QUESTION, "Where will the money be used?"],
  dates: ["What is the price band and minimum investment?", "Who is the registrar and lead manager?", SUBSCRIPTION_QUESTION],
  business: ["What are the main risks?", "How have revenue and profit changed?", "Who are the promoters?"],
  money: ["Is it a fresh issue or an offer for sale?", "How much debt does the company have?", "What does the company do?"],
  numbers: ["How much debt does the company have?", "What are the company's strengths?", "What are the main risks?"],
  risks: ["What are the company's strengths?", "How much debt does the company have?", "What does the company do?"],
};

const groupOf = (q: string): string | null => PROMPT_GROUPS.find((g) => g.questions.includes(q))?.key ?? null;

/** Three questions to offer after an answer: related to the last one first, never one already asked. */
export function followUps(lastQuestion: string, asked: string[], count = 3): string[] {
  const done = new Set(asked.map((a) => a.trim().toLowerCase()));
  const kind = instantKind(lastQuestion);
  const key = groupOf(lastQuestion) ?? (kind === "price" ? "basics" : kind === "subscription" || kind === "dates" ? "dates" : kind === "registrar" ? "risks" : "business");
  const pool = [...(RELATED[key] ?? []), ...ALL_PROMPTS];
  const out: string[] = [];
  for (const q of pool) {
    if (out.length >= count) break;
    if (!done.has(q.toLowerCase()) && !out.includes(q)) out.push(q);
  }
  return out;
}

/** The four questions shown, by stage: price and dates before it opens, demand while open, business always. */
export function cardQuestions(status: Ipo["status"]): string[] {
  if (status === "open") return [SUBSCRIPTION_QUESTION, "What is the price band and minimum investment?", "Where will the money be used?", "What are the main risks?"];
  if (status === "upcoming") return ["What is the price band and minimum investment?", "What are the important dates?", "What does the company do?", "What are the main risks?"];
  return ["What are the important dates?", "What does the company do?", "How have revenue and profit changed?", "What are the main risks?"];
}

/** The ready questions in the person's language. The English text stays the question's identity: it is what the app
 * matches for instant answers and follow-ups, and what the server suggests. */
const QUESTION_KEY: Record<string, TranslationKey> = {
  "Where will the money be used?": "ipoDetail.q.money",
  "Is it a fresh issue or an offer for sale?": "ipoDetail.q.freshOrOfs",
  "What does the company do?": "ipoDetail.q.business",
  "What are the main risks?": "ipoDetail.q.risks",
  "Who are the promoters?": "ipoDetail.q.promoters",
  "How have revenue and profit changed?": "ipoDetail.q.financials",
  "What are the company's strengths?": "ipoDetail.q.strengths",
  "What is the price band and minimum investment?": "ipoDetail.q.price",
  "What are the important dates?": "ipoDetail.q.dates",
  "How much debt does the company have?": "ipoDetail.q.debt",
  "Who is the registrar and lead manager?": "ipoDetail.q.registrar",
  "How are shares reserved for each investor type?": "ipoDetail.q.reservation",
  [SUBSCRIPTION_QUESTION]: "ipoDetail.q.subscription",
};

/** A ready question as shown; any other text (typed by the person) comes back unchanged. */
export function questionLabel(question: string, t: Translate): string {
  const key = QUESTION_KEY[question];
  return key ? t(key) : question;
}

export function groupLabel(key: PromptGroup["key"], t: Translate): string {
  return t(`ipoDetail.grp.${key}`);
}
