// Business financial tracker: an owner enters the company's figures once a quarter and sees the trend.
// Everything here is pure (no storage, no network) so it can be tested on its own. Amounts are ₹ crore.
//
// A quarter is named by the Indian financial year it belongs to: `fy` is the calendar year in which the
// financial year ENDS (FY 2026-27 → 2027), and `quarter` 1..4 is Apr–Jun, Jul–Sep, Oct–Dec, Jan–Mar.
import type { Translate, TranslationKey } from "@/lib/i18n";

export type QuarterNo = 1 | 2 | 3 | 4;

export interface QuarterRef {
  fy: number;
  quarter: QuarterNo;
}

export interface QuarterEntry extends QuarterRef {
  revenue: number;
  /** Profit after tax; negative for a loss. */
  pat: number;
  ebitda: number | null;
  netWorth: number | null;
  /** Total borrowings at the end of the quarter. */
  debt: number | null;
}

/** How far back a quarter can be entered. */
export const TRACKER_YEARS_BACK = 3;
export const TRACKER_MAX_AMOUNT = 100000; // ₹1 lakh crore: far above any company this tool is for
const MIN_FY = 2015;
const MAX_FY = 2100;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Quarters counted on one line, so two quarters can be compared and stepped through. */
export function quarterIndex(q: QuarterRef): number {
  return q.fy * 4 + (q.quarter - 1);
}

export function quarterFromIndex(i: number): QuarterRef {
  return { fy: Math.floor(i / 4), quarter: ((((i % 4) + 4) % 4) + 1) as QuarterNo };
}

export function sameQuarter(a: QuarterRef, b: QuarterRef): boolean {
  return a.fy === b.fy && a.quarter === b.quarter;
}

/** The quarter a date (YYYY-MM-DD, IST) falls in. */
export function quarterOf(date: string): QuarterRef {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  if (month >= 4 && month <= 6) return { fy: year + 1, quarter: 1 };
  if (month >= 7 && month <= 9) return { fy: year + 1, quarter: 2 };
  if (month >= 10) return { fy: year + 1, quarter: 3 };
  return { fy: year, quarter: 4 };
}

/** The newest quarter that has ended: figures can only be entered for a finished quarter. */
export function lastCompletedQuarter(today: string): QuarterRef {
  return quarterFromIndex(quarterIndex(quarterOf(today)) - 1);
}

/** "Q2 FY 2026-27" */
export function quarterLabel(q: QuarterRef): string {
  return `Q${q.quarter} FY ${q.fy - 1}-${String(q.fy % 100).padStart(2, "0")}`;
}

/** "Q2 '27": short enough for a chart axis. */
export function quarterShort(q: QuarterRef): string {
  return `Q${q.quarter} '${String(q.fy % 100).padStart(2, "0")}`;
}

/** "Jul to Sep 2026". With `t`, in the chosen language. */
export function quarterMonths(q: QuarterRef, t?: Translate): string {
  const first = q.quarter === 4 ? 0 : q.quarter * 3; // month index: Q1 Apr(3), Q2 Jul(6), Q3 Oct(9), Q4 Jan(0)
  const year = q.quarter === 4 ? q.fy : q.fy - 1;
  if (t) return t("myBusiness.tracker.months", { from: t(`myBusiness.mon.${first + 1}` as TranslationKey), to: t(`myBusiness.mon.${first + 3}` as TranslationKey), year });
  return `${MONTHS[first]} to ${MONTHS[first + 2]} ${year}`;
}

function amount(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

/** Rows as the server returns them → clean entries, oldest first, one per quarter. Junk rows are dropped. */
export function sanitizeEntries(input: unknown): QuarterEntry[] {
  if (!Array.isArray(input)) return [];
  const byIndex = new Map<number, QuarterEntry>();
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const fy = Number(r.fy);
    const quarter = Number(r.quarter);
    const revenue = amount(r.revenue);
    const pat = amount(r.pat);
    if (!Number.isInteger(fy) || fy < MIN_FY || fy > MAX_FY) continue;
    if (![1, 2, 3, 4].includes(quarter)) continue;
    if (revenue === null || revenue < 0 || pat === null) continue;
    const netWorth = amount(r.net_worth ?? r.netWorth);
    const debt = amount(r.debt);
    const entry: QuarterEntry = { fy, quarter: quarter as QuarterNo, revenue, pat, ebitda: amount(r.ebitda), netWorth, debt: debt !== null && debt < 0 ? null : debt };
    byIndex.set(quarterIndex(entry), entry);
  }
  return [...byIndex.values()].sort((a, b) => quarterIndex(a) - quarterIndex(b));
}

export interface EntryInput {
  quarter: QuarterRef | null;
  revenue: number | null;
  pat: number | null;
  ebitda: number | null;
  netWorth: number | null;
  debt: number | null;
}

export type EntryProblem = "quarter" | "future" | "too_old" | "revenue" | "pat" | "too_large" | "ebitda_over_revenue" | "pat_over_revenue";

/** The same sentences in the app's wording tables, for the screen. */
export const ENTRY_PROBLEM_KEY: Record<EntryProblem, TranslationKey> = {
  quarter: "myBusiness.tracker.p.quarter",
  future: "myBusiness.tracker.p.future",
  too_old: "myBusiness.tracker.p.tooOld",
  revenue: "myBusiness.tracker.p.revenue",
  pat: "myBusiness.tracker.p.pat",
  too_large: "myBusiness.tracker.p.tooLarge",
  ebitda_over_revenue: "myBusiness.tracker.p.ebitda",
  pat_over_revenue: "myBusiness.tracker.p.patRevenue",
};

export const ENTRY_PROBLEM_TEXT: Record<EntryProblem, string> = {
  quarter: "Choose the quarter these figures are for.",
  future: "This quarter has not ended yet. Enter it after the quarter closes.",
  too_old: `Figures can be entered for the last ${TRACKER_YEARS_BACK} years only.`,
  revenue: "Enter the revenue for the quarter. It cannot be negative.",
  pat: "Enter the profit after tax for the quarter. Use a minus sign for a loss.",
  too_large: "One of the amounts is too large. All amounts are in ₹ crore.",
  ebitda_over_revenue: "EBITDA is larger than revenue. Check both figures; all amounts are in ₹ crore.",
  pat_over_revenue: "Profit is larger than revenue. Check both figures; all amounts are in ₹ crore.",
};

/** The first thing wrong with what was typed, or null when it can be saved. */
export function entryProblem(input: EntryInput, today: string): EntryProblem | null {
  if (!input.quarter) return "quarter";
  const last = quarterIndex(lastCompletedQuarter(today));
  const idx = quarterIndex(input.quarter);
  if (idx > last) return "future";
  if (idx <= last - TRACKER_YEARS_BACK * 4) return "too_old";
  if (input.revenue === null || input.revenue < 0) return "revenue";
  if (input.pat === null) return "pat";
  const all = [input.revenue, input.pat, input.ebitda, input.netWorth, input.debt].filter((n): n is number => n !== null);
  if (all.some((n) => Math.abs(n) > TRACKER_MAX_AMOUNT)) return "too_large";
  if (input.ebitda !== null && input.ebitda > input.revenue) return "ebitda_over_revenue";
  if (input.pat > input.revenue) return "pat_over_revenue";
  return null;
}

export function toEntry(input: EntryInput): QuarterEntry {
  const q = input.quarter as QuarterRef;
  return { fy: q.fy, quarter: q.quarter, revenue: input.revenue as number, pat: input.pat as number, ebitda: input.ebitda, netWorth: input.netWorth, debt: input.debt !== null && input.debt < 0 ? null : input.debt };
}

/** Put an entry into the list, replacing the same quarter if it is already there. Returns a new, sorted list. */
export function withEntry(entries: QuarterEntry[], entry: QuarterEntry): QuarterEntry[] {
  return [...entries.filter((e) => !sameQuarter(e, entry)), entry].sort((a, b) => quarterIndex(a) - quarterIndex(b));
}

export function withoutEntry(entries: QuarterEntry[], q: QuarterRef): QuarterEntry[] {
  return entries.filter((e) => !sameQuarter(e, q));
}

export interface QuarterChoice extends QuarterRef {
  label: string;
  months: string;
  filled: boolean;
}

/** The quarters that can be entered today, newest first. */
export function quarterChoices(today: string, entries: QuarterEntry[]): QuarterChoice[] {
  const last = quarterIndex(lastCompletedQuarter(today));
  const filled = new Set(entries.map(quarterIndex));
  const out: QuarterChoice[] = [];
  for (let i = last; i > last - TRACKER_YEARS_BACK * 4; i--) {
    const q = quarterFromIndex(i);
    out.push({ ...q, label: quarterLabel(q), months: quarterMonths(q), filled: filled.has(i) });
  }
  return out;
}

/** Change from `from` to `to` in percent. No answer when the starting figure is zero or negative. */
export function pctChange(from: number | null | undefined, to: number | null | undefined): number | null {
  if (from === null || from === undefined || to === null || to === undefined) return null;
  if (from <= 0) return null;
  return Math.round(((to - from) / from) * 1000) / 10;
}

function ratio(a: number | null, b: number | null, scale = 1): number | null {
  if (a === null || b === null || b <= 0) return null;
  return Math.round((a / b) * scale * 10) / 10;
}

function find(entries: QuarterEntry[], index: number): QuarterEntry | undefined {
  return entries.find((e) => quarterIndex(e) === index);
}

export interface Trailing {
  /** The four quarters added up, oldest first. */
  quarters: QuarterEntry[];
  revenue: number;
  pat: number;
  ebitda: number | null;
  patMarginPct: number | null;
}

const sum = (list: number[]) => Math.round(list.reduce((s, n) => s + n, 0) * 100) / 100;

/** The last twelve months: the four quarters ending at `end`. Null unless all four have been entered. */
export function trailingTwelveMonths(entries: QuarterEntry[], end: QuarterRef): Trailing | null {
  const last = quarterIndex(end);
  const four = [3, 2, 1, 0].map((back) => find(entries, last - back));
  if (four.some((e) => !e)) return null;
  const quarters = four as QuarterEntry[];
  const revenue = sum(quarters.map((e) => e.revenue));
  const pat = sum(quarters.map((e) => e.pat));
  const ebitda = quarters.every((e) => e.ebitda !== null) ? sum(quarters.map((e) => e.ebitda as number)) : null;
  return { quarters, revenue, pat, ebitda, patMarginPct: ratio(pat, revenue, 100) };
}

export interface TrackerSummary {
  latest: QuarterEntry | null;
  /** Revenue against the quarter before. */
  revenueQoQ: number | null;
  /** Revenue against the same quarter a year earlier, which removes seasonal swings. */
  revenueYoY: number | null;
  patYoY: number | null;
  patMarginPct: number | null;
  ebitdaMarginPct: number | null;
  debtToEquity: number | null;
  trailing: Trailing | null;
  /** Trailing revenue against the trailing revenue a year earlier. Needs eight quarters in a row. */
  trailingRevenueGrowth: number | null;
  /** Quarters between the first entry and the last finished quarter that have not been entered, oldest first. */
  missing: QuarterRef[];
  /** The last finished quarter, when it has not been entered yet. */
  due: QuarterRef | null;
  /** Quarters in a row ending at the latest entry. */
  streak: number;
}

export function buildSummary(entries: QuarterEntry[], today: string): TrackerSummary {
  const lastDone = lastCompletedQuarter(today);
  const latest = entries.length ? entries[entries.length - 1] : null;
  const empty: TrackerSummary = { latest: null, revenueQoQ: null, revenueYoY: null, patYoY: null, patMarginPct: null, ebitdaMarginPct: null, debtToEquity: null, trailing: null, trailingRevenueGrowth: null, missing: [], due: lastDone, streak: 0 };
  if (!latest) return empty;

  const at = quarterIndex(latest);
  const prev = find(entries, at - 1);
  const yearAgo = find(entries, at - 4);
  const trailing = trailingTwelveMonths(entries, latest);
  const trailingBefore = trailingTwelveMonths(entries, quarterFromIndex(at - 4));

  const missing: QuarterRef[] = [];
  const have = new Set(entries.map(quarterIndex));
  for (let i = quarterIndex(entries[0]); i <= quarterIndex(lastDone); i++) if (!have.has(i)) missing.push(quarterFromIndex(i));

  let streak = 1;
  while (have.has(at - streak)) streak++;

  return {
    latest,
    revenueQoQ: pctChange(prev?.revenue, latest.revenue),
    revenueYoY: pctChange(yearAgo?.revenue, latest.revenue),
    patYoY: pctChange(yearAgo?.pat, latest.pat),
    patMarginPct: ratio(latest.pat, latest.revenue, 100),
    ebitdaMarginPct: ratio(latest.ebitda, latest.revenue, 100),
    debtToEquity: latest.debt !== null && latest.netWorth !== null && latest.netWorth > 0 ? Math.round((latest.debt / latest.netWorth) * 100) / 100 : null,
    trailing,
    trailingRevenueGrowth: trailing && trailingBefore ? pctChange(trailingBefore.revenue, trailing.revenue) : null,
    missing,
    due: have.has(quarterIndex(lastDone)) ? null : lastDone,
    streak,
  };
}

export interface ChartBar extends QuarterRef {
  label: string;
  revenue: number;
  pat: number;
  /** 0..1 of the tallest revenue bar. */
  revenueHeight: number;
  /** 0..1 on the same scale as revenue, from the size of the profit or loss. */
  patHeight: number;
  loss: boolean;
}

/** The newest `count` quarters as bars on one scale, oldest first. */
export function chartBars(entries: QuarterEntry[], count = 8): ChartBar[] {
  const shown = entries.slice(-count);
  const peak = Math.max(0, ...shown.map((e) => Math.max(e.revenue, Math.abs(e.pat))));
  return shown.map((e) => ({
    fy: e.fy,
    quarter: e.quarter,
    label: quarterShort(e),
    revenue: e.revenue,
    pat: e.pat,
    revenueHeight: peak > 0 ? e.revenue / peak : 0,
    patHeight: peak > 0 ? Math.abs(e.pat) / peak : 0,
    loss: e.pat < 0,
  }));
}

const cr = (n: number | null) => (n === null ? "not given" : `₹${n} Cr`);
const pc = (n: number | null) => (n === null ? "n/a" : `${n > 0 ? "+" : ""}${n}%`);

/** What is sent to the advisory team when the owner books a call from the tracker. Nothing is sent before that. */
export function trackerPayload(entries: QuarterEntry[], s: TrackerSummary): Record<string, string | number> {
  const out: Record<string, string | number> = { "Quarters entered": entries.length };
  if (s.latest) {
    out["Latest quarter"] = quarterLabel(s.latest);
    out["Latest revenue"] = cr(s.latest.revenue);
    out["Latest PAT"] = cr(s.latest.pat);
    out["Revenue vs last year"] = pc(s.revenueYoY);
  }
  if (s.trailing) {
    out["Last 12 months revenue"] = cr(s.trailing.revenue);
    out["Last 12 months PAT"] = cr(s.trailing.pat);
  }
  if (s.debtToEquity !== null) out["Debt to equity"] = `${s.debtToEquity}x`;
  return out;
}

export function trackerMessage(s: TrackerSummary): string {
  if (!s.latest) return "Financial tracker: no quarters entered yet.";
  const parts = [`Financial tracker: ${quarterLabel(s.latest)} revenue ₹${s.latest.revenue} Cr, PAT ₹${s.latest.pat} Cr`];
  if (s.revenueYoY !== null) parts.push(`revenue ${pc(s.revenueYoY)} vs last year`);
  if (s.trailing) parts.push(`last 12 months revenue ₹${s.trailing.revenue} Cr, PAT ₹${s.trailing.pat} Cr`);
  return parts.join(" | ");
}
