// What the dashboard can tell an owner from their own figures: a short briefing, measures moving the same way for
// three months, a "what if" on money, and how regularly they keep it up to date. Pure; no advice, no forecasts.
import { changeOf, englishT, formatKpi, KPI_SETS, MONEY, monthLabel, say, shiftMonth, type Kpi, type Months } from "@/features/business/kpi";
import { insightsFor, lakhText, moneySummary, targetStatus } from "@/features/business/owner";
import type { Translate } from "@/lib/i18n";

const valueIn = (kpi: Kpi, months: Months, month: string) => (months[month] ? kpi.value(months[month], months[shiftMonth(month, -1)] ?? null) : null);

/** Two to four plain sentences about the month. */
export function briefing(industry: string, months: Months, month: string, targets: Record<string, number>, t: Translate = englishT): string[] {
  const names = MONEY[industry];
  const money = moneySummary(industry, months, month);
  const income = say(t, names.incomeLabel).toLowerCase();
  const cost = say(t, names.costLabel).toLowerCase();
  const out: string[] = [];
  if (money.profit !== null && money.income !== null) {
    const result = money.profit < 0 ? t("myBusiness.brief.lossOf", { amount: lakhText(-money.profit) }) : t("myBusiness.brief.profitOf", { amount: lakhText(money.profit) });
    const compared = money.profitChange === null || money.profitChange === 0 ? "" : t(money.profitChange > 0 ? "myBusiness.brief.better" : "myBusiness.brief.worse", { amount: lakhText(Math.abs(money.profitChange)), month: monthLabel(shiftMonth(month, -1), true, t) });
    out.push(t("myBusiness.brief.made", { month: monthLabel(month, false, t), result, incomeName: income, income: lakhText(money.income), compared }));
  } else out.push(t("myBusiness.brief.add", { income, cost, month: monthLabel(month, false, t) }));

  const insights = insightsFor(industry, months, month, t);
  const good = insights.find((i) => i.good);
  const bad = insights.find((i) => !i.good);
  if (good) out.push(t("myBusiness.brief.good", { text: good.text }));
  if (bad) out.push(t("myBusiness.brief.look", { text: bad.text }));

  const set = (KPI_SETS[industry]?.kpis ?? []).map((k) => targetStatus(valueIn(k, months, month), targets[k.key], k, t)).filter((s) => s !== null);
  if (set.length) out.push(t(set.length === 1 ? "myBusiness.brief.targetsOne" : "myBusiness.brief.targetsMany", { met: set.filter((s) => s.met).length, n: set.length }));
  return out;
}

export interface Trend {
  key: string;
  label: string;
  good: boolean;
  text: string;
}

/** Measures that moved the same way in each of the last three months: more telling than one month. */
export function trendsFor(industry: string, months: Months, month: string, t: Translate = englishT): Trend[] {
  const out: Trend[] = [];
  for (const kpi of KPI_SETS[industry]?.kpis ?? []) {
    if (!kpi.better) continue;
    const v = [-3, -2, -1, 0].map((n) => valueIn(kpi, months, shiftMonth(month, n)));
    const steps = [1, 2, 3].map((i) => changeOf(v[i], v[i - 1], kpi)?.direction);
    const direction = steps[0];
    if ((direction !== "up" && direction !== "down") || steps.some((s) => s !== direction)) continue;
    out.push({
      key: kpi.key,
      label: say(t, kpi.label),
      good: direction === kpi.better,
      text: t(direction === "up" ? "myBusiness.trend.up" : "myBusiness.trend.down", { label: say(t, kpi.label), from: formatKpi(v[0], kpi.unit), to: formatKpi(v[3], kpi.unit) }),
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
