// The dashboard from the owner's side: money first, what changed in plain words and what to check, their own
// targets, a yearly view and a report to send. Pure. It describes the owner's figures; it does not grade the
// business or advise on investments.
import { changeOf, formatKpi, KPI_SETS, MONEY, moneyOf, monthLabel, shiftMonth, type Kpi, type Months, type Unit } from "@/features/business/kpi";

export interface MoneySummary {
  income: number | null;
  cost: number | null;
  profit: number | null;
  margin: number | null;
  /** Percent change from the month before; null when it cannot be said. */
  incomeChange: number | null;
  /** Change in what was left over, in ₹ lakh. */
  profitChange: number | null;
}

const left = (industry: string, months: Months, month: string) => {
  const { income, cost } = moneyOf(industry, months[month]);
  return { income, cost, profit: income !== null && cost !== null ? income - cost : null };
};

export function moneySummary(industry: string, months: Months, month: string): MoneySummary {
  const now = left(industry, months, month);
  const before = left(industry, months, shiftMonth(month, -1));
  return {
    ...now,
    margin: now.profit !== null && now.income ? (now.profit / now.income) * 100 : null,
    incomeChange: now.income !== null && before.income ? ((now.income - before.income) / before.income) * 100 : null,
    profitChange: now.profit !== null && before.profit !== null ? now.profit - before.profit : null,
  };
}

/** Where to look when a measure moves the unwelcome way. Questions to ask, not conclusions. */
const CHECKS: Record<string, Record<string, string>> = {
  healthcare: {
    occupancy: "Which departments had empty beds? Did referrals or admissions slow down?",
    perBed: "Did the mix of treatments or discounts change?",
    perPatient: "Were more small cases treated, or more discounts given?",
    patientGrowth: "Which doctor, department or referral source brought fewer patients?",
    margin: "Which expense grew faster than revenue: staff, consumables or rent?",
    collectionDays: "Which insurer or scheme payments are pending longest?",
    staffShare: "Did overtime, hiring or lower revenue raise the share?",
  },
  hotels: {
    occupancy: "Was it the season, your online rating or your listed price?",
    adr: "Were more rooms sold at a discount or through high-commission channels?",
    revpar: "Check price and occupancy together: which of the two fell?",
    bookingGrowth: "Which booking channel brought fewer guests?",
    margin: "Which cost grew: commissions, staff, power or food?",
    collectionDays: "Which companies or travel agents have not paid?",
    staffShare: "Can shifts follow the occupancy better?",
    commissionShare: "Can more guests book directly with you?",
  },
  manufacturing: {
    utilisation: "Was it orders, machine breakdowns, power or raw material supply?",
    perEmployee: "Was there idle time, absence or a change in product mix?",
    rejection: "Which line, shift or raw material batch had the most rejections?",
    unitCost: "Did raw material prices rise, or was output lower on the same expenses?",
    margin: "Did selling prices keep up with raw material and other costs?",
    onTime: "What delayed orders: material, machines or planning?",
    collectionDays: "Which buyers are past their credit period?",
    staffShare: "Was it overtime, new hiring or lower sales?",
  },
  retail: {
    billValue: "Are customers buying fewer items, or cheaper ones?",
    turnover: "Which stock is not moving?",
    grossMargin: "Were there heavier discounts or higher purchase prices?",
    salesGrowth: "Was it fewer customers or smaller bills?",
    perCustomer: "Which products did regular customers stop buying?",
    returnRate: "Which products come back most, and why?",
    collectionDays: "Which credit customers are late?",
    staffShare: "Do staff hours match the busy hours?",
  },
  it: {
    mrr: "Which contracts ended or were reduced?",
    retention: "Why did clients leave? Ask each of them.",
    perClient: "Were new clients smaller, or were prices reduced?",
    revenueGrowth: "Was it one-off project work or recurring work that fell?",
    margin: "Did salaries or software costs grow faster than revenue?",
    perPerson: "Is part of the team without billable work?",
    collectionDays: "Which invoices are overdue?",
    staffShare: "Did salaries rise faster than billing?",
  },
};

export interface Insight {
  key: string;
  label: string;
  good: boolean;
  text: string;
  /** Only for a change in the unwelcome direction. */
  check: string | null;
}

const valueIn = (kpi: Kpi, months: Months, month: string) => (months[month] ? kpi.value(months[month], months[shiftMonth(month, -1)] ?? null) : null);

/** What moved since the month before: the unwelcome first, then the welcome. */
export function insightsFor(industry: string, months: Months, month: string): Insight[] {
  const beforeKey = shiftMonth(month, -1);
  const out: Insight[] = [];
  for (const kpi of KPI_SETS[industry]?.kpis ?? []) {
    const now = valueIn(kpi, months, month);
    const before = valueIn(kpi, months, beforeKey);
    const change = changeOf(now, before, kpi);
    if (!change || change.good === null) continue;
    out.push({
      key: kpi.key,
      label: kpi.label,
      good: change.good,
      text: `${kpi.label} went ${change.direction} from ${formatKpi(before, kpi.unit)} to ${formatKpi(now, kpi.unit)}.`,
      check: change.good ? null : (CHECKS[industry]?.[kpi.key] ?? null),
    });
  }
  return out.sort((a, b) => Number(a.good) - Number(b.good));
}

export interface TargetStatus {
  met: boolean;
  text: string;
}

/** The owner's own target for a measure. "Down" measures are met at or below it. */
export function targetStatus(value: number | null, target: number | undefined, kpi: Pick<Kpi, "unit" | "better">): TargetStatus | null {
  if (value === null || target === undefined) return null;
  const met = kpi.better === "down" ? value <= target : value >= target;
  const gap = Math.abs(value - target);
  const size = kpi.unit === "percent" ? `${gap.toLocaleString("en-IN", { maximumFractionDigits: 1 })} ${gap.toFixed(1) === "1.0" ? "point" : "points"}` : formatKpi(gap, kpi.unit);
  return { met, text: met ? `On target (${formatKpi(target, kpi.unit)})` : `${size} ${kpi.better === "down" ? "above" : "short of"} target ${formatKpi(target, kpi.unit)}` };
}

export interface YearView {
  /** How many of the last 12 months have both money figures. */
  months: number;
  income: number | null;
  profit: number | null;
  /** Average month × 12. */
  yearlyIncome: number | null;
  yearlyProfit: number | null;
}

export function yearView(industry: string, months: Months, month: string): YearView {
  const full = Array.from({ length: 12 }, (_, i) => left(industry, months, shiftMonth(month, -i))).filter((m) => m.profit !== null);
  const n = full.length;
  if (!n) return { months: 0, income: null, profit: null, yearlyIncome: null, yearlyProfit: null };
  const income = full.reduce((a, m) => a + (m.income as number), 0);
  const profit = full.reduce((a, m) => a + (m.profit as number), 0);
  return { months: n, income, profit, yearlyIncome: (income / n) * 12, yearlyProfit: (profit / n) * 12 };
}

/** ₹ lakh written in crore once it is large enough to read better that way. */
export const lakhText = (v: number | null): string => (v !== null && Math.abs(v) >= 100 ? `₹${(v / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })} Cr` : formatKpi(v, "lakh"));

/** Read back what was typed, and catch rupees typed where lakh were asked. */
export function readBack(unit: "rupees" | "lakh" | "count", value: number | null): { text: string; warning: boolean } | null {
  if (value === null) return null;
  const n = (v: number) => v.toLocaleString("en-IN", { maximumFractionDigits: 0 });
  if (unit === "count") return { text: n(value), warning: false };
  if (unit === "rupees") return { text: `₹${n(value)}`, warning: false };
  const warning = value >= 10_000; // ₹100 crore in one month
  return { text: `${lakhText(value)} = ₹${n(value * 100_000)}${warning ? ". Very large: did you type rupees instead of lakh?" : ""}`, warning };
}

/** A plain-text report the owner can send to a partner or accountant. */
export function reportText(industry: string, label: string, months: Months, month: string, targets: Record<string, number>): string {
  const money = moneySummary(industry, months, month);
  const names = MONEY[industry];
  const lines = [`${label}: ${monthLabel(month)}`, ""];
  lines.push(`${names.incomeLabel}: ${lakhText(money.income)}`, `${names.costLabel}: ${lakhText(money.cost)}`, `Left over: ${lakhText(money.profit)}`, "");
  for (const kpi of KPI_SETS[industry].kpis) {
    const now = valueIn(kpi, months, month);
    const change = changeOf(now, valueIn(kpi, months, shiftMonth(month, -1)), kpi);
    const target = targetStatus(now, targets[kpi.key], kpi);
    lines.push(`${kpi.label}: ${formatKpi(now, kpi.unit as Unit)}${change ? ` (${change.text})` : ""}${target ? ` — ${target.text}` : ""}`);
  }
  lines.push("", "From figures entered by the business; not verified. Be IPO Ready.");
  return lines.join("\n");
}

export interface Highlight {
  icon: "trophy" | "trending-up" | "trending-down" | "calculator" | "checkmark-done";
  label: string;
  value: string;
}

/** A few things an owner likes to know at a glance, over the six months ending with `month`. */
export function highlightsFor(industry: string, months: Months, month: string): Highlight[] {
  const window = Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5))
    .map((m) => ({ month: m, ...left(industry, months, m) }))
    .filter((m): m is { month: string; income: number; cost: number; profit: number } => m.profit !== null);
  if (window.length < 2) return [];
  const best = window.reduce((a, b) => (b.profit > a.profit ? b : a));
  const first = window[0];
  const last = window[window.length - 1];
  const out: Highlight[] = [{ icon: "trophy", label: `Best month: ${monthLabel(best.month, true)}`, value: lakhText(best.profit) }];
  if (first.income > 0) {
    const growth = ((last.income - first.income) / first.income) * 100;
    out.push({ icon: growth < 0 ? "trending-down" : "trending-up", label: `${MONEY[industry].incomeLabel} since ${monthLabel(first.month, true)}`, value: `${growth >= 0 ? "+" : "−"}${Math.abs(growth).toFixed(1)}%` });
  }
  out.push({ icon: "calculator", label: "Average monthly profit", value: lakhText(window.reduce((a, m) => a + m.profit, 0) / window.length) });
  out.push({ icon: "checkmark-done", label: "Months in profit", value: `${window.filter((m) => m.profit > 0).length} of ${window.length}` });
  return out;
}
