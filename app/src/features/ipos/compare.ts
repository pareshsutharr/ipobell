// Compare IPOs side by side (pure, unit-tested). Numbers are shown as the feed reports them; nothing here ranks
// the IPOs or says which is better.
import { english } from "@/features/ipos/countdownText";
import type { FinancialRow, Ipo } from "@/features/ipos/types";
import { crore, dateRange, inr, pct, times } from "@/lib/format";
import type { Translate } from "@/lib/i18n";

export const MAX_COMPARE = 3;
export const MIN_COMPARE = 2;

/** Slugs from the route (?slugs=a,b,c): trimmed, de-duplicated, at most MAX_COMPARE. */
export function parseSlugs(param: string | string[] | undefined): string[] {
  const raw = Array.isArray(param) ? param.join(",") : (param ?? "");
  const out: string[] = [];
  for (const s of raw.split(",").map((x) => x.trim()).filter(Boolean)) {
    if (!out.includes(s)) out.push(s);
    if (out.length === MAX_COMPARE) break;
  }
  return out;
}

export function addSlug(slugs: string[], slug: string): string[] {
  if (slugs.includes(slug) || slugs.length >= MAX_COMPARE) return slugs;
  return [...slugs, slug];
}

export function removeSlug(slugs: string[], slug: string): string[] {
  return slugs.filter((s) => s !== slug);
}

/** Whether enough IPOs are chosen for a comparison. */
export function canCompare(slugs: string[]): boolean {
  return slugs.length >= MIN_COMPARE && slugs.length <= MAX_COMPARE;
}

/** The wording of the main button on the choosing screen. */
export function compareButtonLabel(count: number, t: Translate = english): string {
  if (count < 1) return t("ipoList.compare.choose2");
  if (count < MIN_COMPARE) return t("ipoList.compare.addOneMore");
  return t("ipoList.compare.compareN", { n: count });
}

/** The slots on the choosing screen: the first two are needed, the third is optional. */
export function slotHint(index: number, t: Translate = english): string {
  return index < MIN_COMPARE ? t("ipoList.compare.slot", { n: index + 1 }) : t("ipoList.compare.slotOptional", { n: index + 1 });
}

/** Width of one IPO's column in the result, so two or three fit the screen without scrolling sideways. */
export function columnWidth(screenWidth: number, count: number, sidePadding: number): number {
  const n = Math.min(MAX_COMPARE, Math.max(1, count));
  return Math.floor((Math.max(280, screenWidth) - sidePadding * 2) / n);
}

/**
 * The financial year to compare. Prospectuses often lead with a part-year (six or nine months); comparing that
 * with another company's full year would mislead, so the latest period ending 31 March is preferred.
 * Rows arrive newest first (period_order 0 = latest).
 */
export function latestFullYear(rows: FinancialRow[] | undefined): FinancialRow | null {
  if (!rows || !rows.length) return null;
  const sorted = [...rows].sort((a, b) => a.period_order - b.period_order);
  return sorted.find((r) => /(^|\D)31\s*(st)?\s*mar|mar(ch)?\.?\s*31/i.test(r.period)) ?? sorted[0];
}

function kpi(ipo: Ipo, key: string): string | null {
  const v = (ipo.kpis ?? []).find((k) => k.key === key)?.value;
  return v && v.trim() ? v.trim() : null;
}

const amount = (n: number | null | undefined): string => (n === null || n === undefined ? "—" : n.toLocaleString("en-IN", { maximumFractionDigits: 2 }));

export interface CompareItem {
  ipo: Ipo;
  financials: FinancialRow[] | undefined;
}

export interface CompareRow {
  label: string;
  values: string[];
  /** Shown under the label, e.g. the unit or which year. */
  note?: string;
}

export interface CompareSection {
  /** Stays the same in every language. */
  id: "issue" | "demand" | "valuation" | "financials" | "afterListing";
  title: string;
  rows: CompareRow[];
}

/** Unit the financial figures are reported in, as the feed states it ("₹ crore", "₹ lakh", …). */
export function unitOf(ipo: Ipo): string {
  const u = ipo.financials?.unit?.trim();
  return u ? u.replace(/^Rs\.?\s*/i, "₹ ") : "₹ crore";
}

export function buildComparison(items: CompareItem[], t: Translate = english): { sections: CompareSection[]; unitsDiffer: boolean; periods: string[] } {
  const years = items.map((it) => latestFullYear(it.financials));
  const units = items.map((it) => unitOf(it.ipo));
  const unitsDiffer = new Set(units.map((u) => u.toLowerCase())).size > 1;
  const fin = (pick: (r: FinancialRow) => number | null) => years.map((y, i) => (y ? `${amount(pick(y))}${unitsDiffer && pick(y) !== null ? ` (${units[i]})` : ""}` : "—"));
  const unitNote = unitsDiffer ? t("ipoList.compare.unitsDiffer") : units[0];

  const sections: CompareSection[] = [
    {
      id: "issue",
      title: t("ipoList.compare.sec.issue"),
      rows: [
        { label: t("ipoList.compare.board"), values: items.map(({ ipo }) => (ipo.board === "sme" ? (ipo.sub_type ?? t("home.sme")) : t("home.mainboard"))) },
        { label: t("ipoList.compare.status"), values: items.map(({ ipo }) => t(`status.${ipo.status}`)) },
        { label: t("ipoList.compare.dates"), values: items.map(({ ipo }) => (ipo.dates_tba ? t("ipoList.compare.tba") : dateRange(ipo.open_date, ipo.close_date))) },
        { label: t("ipoList.compare.issueSize"), values: items.map(({ ipo }) => crore(ipo.issue_size_cr)) },
        { label: t("card.priceBand"), values: items.map(({ ipo }) => (ipo.price_band ? `₹${ipo.price_band}` : "—")) },
        { label: t("ipoList.compare.lotSize"), note: t("ipoList.compare.lotSizeNote"), values: items.map(({ ipo }) => (ipo.lot_size ? t("ipoList.compare.shares", { n: ipo.lot_size }) : "—")) },
        { label: t("ipoList.compare.minInvest"), note: t("ipoList.compare.minInvestNote"), values: items.map(({ ipo }) => inr(ipo.min_investment)) },
      ],
    },
    {
      id: "demand",
      title: t("ipoList.compare.sec.demand"),
      rows: [
        { label: t("ipoList.compare.premium"), note: t("ipoList.compare.premiumNote"), values: items.map(({ ipo }) => (ipo.gmp === null ? "—" : `${inr(ipo.gmp)} (${pct(ipo.gmp_percent)})`)) },
        { label: t("ipoList.compare.subTotal"), note: t("ipoList.compare.subTotalNote"), values: items.map(({ ipo }) => times(ipo.sub_total)) },
        { label: t("ipoList.compare.retail"), note: t("ipoList.compare.retailNote"), values: items.map(({ ipo }) => times(ipo.sub_retail)) },
        { label: "NII", note: t("ipoList.compare.niiNote"), values: items.map(({ ipo }) => times(ipo.sub_nii)) },
        { label: "QIB", note: t("ipoList.compare.qibNote"), values: items.map(({ ipo }) => times(ipo.sub_qib)) },
      ],
    },
    {
      id: "valuation",
      title: t("ipoList.compare.sec.valuation"),
      rows: [
        { label: t("ipoList.compare.pe"), note: t("ipoList.compare.peNote"), values: items.map(({ ipo }) => kpi(ipo, "pe") ?? "—") },
        { label: "EPS (₹)", note: t("ipoList.compare.epsNote"), values: items.map(({ ipo }) => kpi(ipo, "eps") ?? "—") },
        { label: "RoNW", note: t("ipoList.compare.ronwNote"), values: items.map(({ ipo }) => kpi(ipo, "ronw") ?? "—") },
        { label: "RoCE", note: t("ipoList.compare.roceNote"), values: items.map(({ ipo }) => kpi(ipo, "roce") ?? "—") },
        { label: t("ipoList.compare.pat"), note: t("ipoList.compare.patNote"), values: items.map(({ ipo }) => kpi(ipo, "pat_margin") ?? "—") },
        { label: t("ipoList.compare.de"), note: t("ipoList.compare.deNote"), values: items.map(({ ipo }) => kpi(ipo, "debt_equity") ?? "—") },
      ],
    },
    {
      id: "financials",
      title: t("ipoList.compare.sec.financials"),
      rows: [
        { label: t("ipoList.compare.period"), values: years.map((y) => y?.period ?? "—") },
        { label: t("ipoList.compare.revenue"), note: unitNote, values: fin((r) => r.revenue ?? r.total_income) },
        { label: t("ipoList.compare.profit"), note: unitNote, values: fin((r) => r.profit) },
        { label: t("ipoList.compare.netWorth"), note: unitNote, values: fin((r) => r.net_worth) },
        { label: t("ipoList.compare.borrowing"), note: unitNote, values: fin((r) => r.total_borrowing) },
      ],
    },
    {
      id: "afterListing",
      title: t("ipoList.compare.sec.after"),
      rows: [
        { label: t("ipoList.compare.listingPrice"), values: items.map(({ ipo }) => inr(ipo.listing_price)) },
        { label: t("ipoList.compare.listingDayGain"), note: t("ipoList.compare.listingDayGainNote"), values: items.map(({ ipo }) => pct(ipo.listing_gain_percent)) },
        { label: t("ipoList.compare.gainToday"), values: items.map(({ ipo }) => pct(ipo.current_gain_percent)) },
      ],
    },
  ];

  // A row where no IPO has a value adds nothing; a section with no rows left is dropped.
  const trimmed = sections
    .map((s) => ({ ...s, rows: s.rows.filter((r) => r.values.some((v) => v !== "—")) }))
    .filter((s) => s.rows.length > 0 && !(s.id === "financials" && s.rows.length === 1));
  return { sections: trimmed, unitsDiffer, periods: years.map((y) => y?.period ?? "") };
}
