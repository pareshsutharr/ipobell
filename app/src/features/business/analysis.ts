// What the dashboard can tell an owner from their own figures: a short briefing, measures moving the same way for
// three months, a "what if" on money, and how regularly they keep it up to date. Pure; no advice, no forecasts.
import { changeOf, formatKpi, KPI_SETS, MONEY, monthLabel, shiftMonth, type Kpi, type Months } from "@/features/business/kpi";
import { insightsFor, lakhText, moneySummary, targetStatus } from "@/features/business/owner";

const valueIn = (kpi: Kpi, months: Months, month: string) => (months[month] ? kpi.value(months[month], months[shiftMonth(month, -1)] ?? null) : null);

/** Two to four plain sentences about the month. */
export function briefing(industry: string, months: Months, month: string, targets: Record<string, number>): string[] {
  const names = MONEY[industry];
  const money = moneySummary(industry, months, month);
  const out: string[] = [];
  if (money.profit !== null && money.income !== null) {
    const result = money.profit < 0 ? `a loss of ${lakhText(-money.profit)}` : `a profit of ${lakhText(money.profit)}`;
    const compared = money.profitChange === null || money.profitChange === 0 ? "" : `, ${lakhText(Math.abs(money.profitChange))} ${money.profitChange > 0 ? "better" : "worse"} than ${monthLabel(shiftMonth(month, -1), true)}`;
    out.push(`In ${monthLabel(month)} you made ${result} on ${names.incomeLabel.toLowerCase()} of ${lakhText(money.income)}${compared}.`);
  } else out.push(`Add ${names.incomeLabel.toLowerCase()} and ${names.costLabel.toLowerCase()} for ${monthLabel(month)} to see your profit.`);

  const insights = insightsFor(industry, months, month);
  const good = insights.find((i) => i.good);
  const bad = insights.find((i) => !i.good);
  if (good) out.push(`Good news: ${good.text}`);
  if (bad) out.push(`Look at: ${bad.text}`);

  const set = (KPI_SETS[industry]?.kpis ?? []).map((k) => targetStatus(valueIn(k, months, month), targets[k.key], k)).filter((s) => s !== null);
  if (set.length) out.push(`${set.filter((s) => s.met).length} of your ${set.length} ${set.length === 1 ? "target is" : "targets are"} met.`);
  return out;
}

export interface Trend {
  key: string;
  label: string;
  good: boolean;
  text: string;
}

/** Measures that moved the same way in each of the last three months: more telling than one month. */
export function trendsFor(industry: string, months: Months, month: string): Trend[] {
  const out: Trend[] = [];
  for (const kpi of KPI_SETS[industry]?.kpis ?? []) {
    if (!kpi.better) continue;
    const v = [-3, -2, -1, 0].map((n) => valueIn(kpi, months, shiftMonth(month, n)));
    const steps = [1, 2, 3].map((i) => changeOf(v[i], v[i - 1], kpi)?.direction);
    const direction = steps[0];
    if ((direction !== "up" && direction !== "down") || steps.some((s) => s !== direction)) continue;
    out.push({
      key: kpi.key,
      label: kpi.label,
      good: direction === kpi.better,
      text: `${kpi.label} has ${direction === "up" ? "risen" : "fallen"} three months in a row, from ${formatKpi(v[0], kpi.unit)} to ${formatKpi(v[3], kpi.unit)}.`,
    });
  }
  return out.sort((a, b) => Number(a.good) - Number(b.good));
}

export interface WhatIf {
  profit: number;
  /** Against this month's profit. */
  more: number;
  /** The same difference over twelve months. */
  yearly: number;
}

/** This month's money with income and expenses changed by a percentage each. Arithmetic, not a forecast. */
export function whatIf(income: number | null, cost: number | null, incomePercent: number, costPercent: number): WhatIf | null {
  if (income === null || cost === null) return null;
  const round = (v: number) => Math.round(v * 100) / 100;
  const profit = round(income * (1 + incomePercent / 100) - cost * (1 + costPercent / 100));
  const more = round(profit - (income - cost));
  return { profit, more, yearly: round(more * 12) };
}

/** Months entered without a gap, ending with the latest one entered. */
export function streakOf(months: Months): number {
  const latest = Object.keys(months).sort().reverse()[0];
  let n = 0;
  while (latest && months[shiftMonth(latest, -n)]) n++;
  return n;
}
