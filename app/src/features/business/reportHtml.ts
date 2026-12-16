// The monthly business report as an A4 page of HTML, ready to be printed to PDF: header with the company's logo,
// the money, capacity, every measure against last month, target and benchmark, six-month charts, what to check and
// the yearly picture. Pure. Every word that came from the owner is escaped.
import { compare, type Benchmark } from "@/features/business/benchmarks";
import { themeOf } from "@/features/business/industryTheme";
import { CAPACITY, capacityUse, changeOf, englishT, formatKpi, KPI_SETS, MONEY, moneyOf, monthLabel, say, shiftMonth, type Kpi, type Months } from "@/features/business/kpi";
import { insightsFor, lakhText, moneySummary, targetStatus, yearView } from "@/features/business/owner";
import type { Translate } from "@/lib/i18n";

export interface ReportInput {
  industry: string;
  industryLabel: string;
  category: string;
  company: string;
  /** A data: image, or null. Anything else is ignored. */
  logo: string | null;
  months: Months;
  month: string;
  targets: Record<string, number>;
  benchmarks: Benchmark[];
  /** The day the report is made, already written out. */
  made: string;
  example?: boolean;
  /** The wording, in the language chosen in the app. English when not given. The PDF is drawn by the phone's own
   *  web view, which has Devanagari and Gujarati fonts. */
  t?: Translate;
}

const NAVY = "#0F2D52";
const GOLD = "#B8860B";
const BLUE = "#1D4ED8";
const GOOD = "#15803D";
const BAD = "#B91C1C";
const GREY = "#6B7280";

export const escapeHtml = (v: string): string => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export const safeLogo = (v: string | null): string | null => (v && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : null);

const valueIn = (kpi: Kpi, months: Months, month: string) => (months[month] ? kpi.value(months[month], months[shiftMonth(month, -1)] ?? null) : null);

/** Paired bars for money in and out over six months, with the amounts written above. */
function chart(input: ReportInput, t: Translate): string {
  const keys = Array.from({ length: 6 }, (_, i) => shiftMonth(input.month, i - 5));
  const data = keys.map((m) => ({ m, ...moneyOf(input.industry, input.months[m]) }));
  const top = Math.max(1, ...data.flatMap((d) => [d.income ?? 0, d.cost ?? 0]));
  const W = 720;
  const H = 190;
  const base = H - 24;
  const column = W / keys.length;
  const bar = (x: number, v: number | null, colour: string) => {
    if (v === null) return "";
    const h = Math.max(2, (v / top) * (base - 22));
    return `<rect x="${x}" y="${base - h}" width="30" height="${h}" rx="3" fill="${colour}"/><text x="${x + 15}" y="${base - h - 5}" font-size="10" text-anchor="middle" fill="#374151">${Math.round(v * 10) / 10}</text>`;
  };
  const bars = data
    .map((d, i) => {
      const mid = column * i + column / 2;
      return `${bar(mid - 32, d.income, BLUE)}${bar(mid + 2, d.cost, GOLD)}<text x="${mid}" y="${H - 6}" font-size="11" text-anchor="middle" fill="${GREY}">${monthLabel(d.m, true, t)}</text>`;
    })
    .join("");
  const names = MONEY[input.industry];
  return `<div class="legend"><span><i style="background:${BLUE}"></i>${t("myBusiness.pdf.lakh", { label: say(t, names.incomeLabel) })}</span><span><i style="background:${GOLD}"></i>${t("myBusiness.pdf.lakh", { label: say(t, names.costLabel) })}</span></div>
<svg viewBox="0 0 ${W} ${H}" width="100%"><line x1="0" x2="${W}" y1="${base}" y2="${base}" stroke="#E5E7EB"/>${bars}</svg>`;
}

export function reportHtml(input: ReportInput): string {
  const { industry, months, month } = input;
  const t = input.t ?? englishT;
  const names = MONEY[industry];
  const incomeLabel = say(t, names.incomeLabel);
  const costLabel = say(t, names.costLabel);
  const money = moneySummary(industry, months, month);
  const use = capacityUse(industry, months[month]);
  const capacity = CAPACITY[industry];
  const insights = insightsFor(industry, months, month, t);
  const year = yearView(industry, months, month);
  const previous = shiftMonth(month, -1);
  const logo = safeLogo(input.logo);
  const theme = themeOf(industry);

  const tile = (label: string, value: string, note: string, colour = NAVY) => `<div class="tile"><div class="label">${label}</div><div class="big" style="color:${colour}">${value}</div><div class="note">${note}</div></div>`;
  const tiles = [
    tile(incomeLabel, lakhText(money.income), money.incomeChange === null ? "&nbsp;" : t("myBusiness.pdf.on", { change: `${money.incomeChange >= 0 ? "▲" : "▼"} ${Math.abs(money.incomeChange).toFixed(1)}%`, month: monthLabel(previous, true, t) })),
    tile(costLabel, lakhText(money.cost), "&nbsp;"),
    tile(t(money.profit !== null && money.profit < 0 ? "myBusiness.pdf.loss" : "myBusiness.pdf.profit"), lakhText(money.profit), money.profitChange === null ? "&nbsp;" : t("myBusiness.pdf.on", { change: `${money.profitChange >= 0 ? "▲" : "▼"} ${lakhText(Math.abs(money.profitChange))}`, month: monthLabel(previous, true, t) }), money.profit !== null && money.profit < 0 ? BAD : GOOD),
    tile(t("myBusiness.pdf.margin"), money.margin === null ? "—" : `${money.margin.toFixed(1)}%`, t("myBusiness.pdf.keptOut")),
  ].join("");

  const rows = KPI_SETS[industry].kpis
    .map((kpi) => {
      const now = valueIn(kpi, months, month);
      const before = valueIn(kpi, months, previous);
      const change = changeOf(now, before, kpi, t);
      const target = targetStatus(now, input.targets[kpi.key], kpi, t);
      const mark = input.benchmarks.find((b) => b.kpi === kpi.key);
      const against = mark && now !== null ? compare(now, mark, kpi, t) : null;
      const colour = (good: boolean | null | undefined) => (good === true ? GOOD : good === false ? BAD : "#374151");
      return `<tr><td>${say(t, kpi.label)}</td><td class="n strong">${formatKpi(now, kpi.unit)}</td><td class="n">${formatKpi(before, kpi.unit)}</td><td style="color:${colour(change?.good)}">${change?.text ?? "—"}</td><td style="color:${target ? colour(target.met) : "#374151"}">${target?.text ?? "—"}</td><td>${mark ? `${compare(mark.low, mark, kpi, t).range}${mark.temporary ? "*" : ""}${against ? `<br><span style="color:${colour(against.good)}">${against.text}</span>` : ""}` : "—"}</td></tr>`;
    })
    .join("");

  const used = input.benchmarks.filter((b) => KPI_SETS[industry].kpis.some((k) => k.key === b.kpi));
  const sources = [...new Set(used.map((b) => `${b.sourceName}${b.period ? `, ${say(t, b.period)}` : ""}${b.scope ? ` (${say(t, b.scope)})` : ""}`))];

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
@page { size: A4; margin: 12mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, "Noto Sans Devanagari", "Noto Sans Gujarati", sans-serif; color: #1F2937; font-size: 12px; }
.head { display: flex; align-items: center; gap: 14px; background: linear-gradient(135deg, ${theme.from}, ${theme.to}); color: #fff; padding: 16px 18px; border-radius: 12px; border-bottom: 4px solid ${theme.glow}; }
.logo { width: 58px; height: 58px; border-radius: 10px; background: #fff; display: flex; align-items: center; justify-content: center; overflow: hidden; color: ${theme.accent}; font-size: 26px; font-weight: 700; flex: none; }
.logo img { max-width: 52px; max-height: 52px; }
.head h1 { margin: 0; font-size: 21px; }
.head .sub { opacity: .8; margin-top: 2px; }
.head .when { margin-left: auto; text-align: right; }
.head .when b { display: block; font-size: 16px; color: ${theme.glow}; }
h2 { font-size: 13px; color: ${theme.accent}; margin: 18px 0 8px; padding-bottom: 4px; border-bottom: 2px solid ${theme.accent}33; }
section { break-inside: avoid; }
.tiles { display: flex; gap: 8px; margin-top: 12px; }
.tile { flex: 1; border: 1px solid #E5E7EB; border-radius: 10px; padding: 10px 12px; }
.label { color: ${GREY}; font-size: 11px; }
.big { font-size: 20px; font-weight: 700; margin: 2px 0; }
.note { color: ${GREY}; font-size: 10px; }
table { width: 100%; border-collapse: collapse; }
th { text-align: left; background: #F3F4F6; color: ${theme.accent}; font-size: 10.5px; padding: 6px; }
td { border-bottom: 1px solid #E5E7EB; padding: 6px; vertical-align: top; }
td.n, th.n { text-align: right; white-space: nowrap; }
.strong { font-weight: 700; }
.bar { height: 10px; background: #E5E7EB; border-radius: 5px; overflow: hidden; }
.bar div { height: 10px; background: ${theme.accent}; }
.legend { display: flex; gap: 16px; color: ${GREY}; margin-bottom: 4px; }
.legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 5px; }
ul { margin: 0; padding-left: 0; list-style: none; }
li { margin-bottom: 5px; }
.check { color: ${GREY}; }
.foot { margin-top: 16px; padding-top: 8px; border-top: 1px solid #E5E7EB; color: ${GREY}; font-size: 9.5px; line-height: 1.5; }
</style></head><body>
<div class="head">
<div class="logo">${logo ? `<img src="${logo}" alt="">` : escapeHtml(input.company.trim().charAt(0).toUpperCase() || "B")}</div>
<div><h1>${escapeHtml(input.company)}</h1><div class="sub">${escapeHtml(input.industryLabel)} · ${escapeHtml(input.category)}</div></div>
<div class="when"><b>${monthLabel(month, false, t)}</b>${t("myBusiness.pdf.heading")}${input.example ? `<br>${t("myBusiness.pdf.example")}` : ""}</div>
</div>
<div class="tiles">${tiles}</div>
${
  use && capacity
    ? `<section><h2>${say(t, capacity.title)}</h2><div class="bar"><div style="width:${Math.min(100, use.percent).toFixed(1)}%"></div></div><p>${t("myBusiness.pdf.capacity", { used: use.used.toLocaleString("en-IN"), total: use.total.toLocaleString("en-IN"), unit: say(t, capacity.unit), word: say(t, capacity.usedWord) })} (<b>${use.percent.toFixed(1)}%</b>) · ${use.free.toLocaleString("en-IN")} ${say(t, capacity.freeWord)}</p></section>`
    : ""
}
<section><h2>${t("myBusiness.pdf.keyMeasures")}</h2><table><thead><tr><th>${t("myBusiness.pdf.measure")}</th><th class="n">${monthLabel(month, true, t)}</th><th class="n">${monthLabel(previous, true, t)}</th><th>${t("myBusiness.pdf.change")}</th><th>${t("myBusiness.pdf.target")}</th><th>${t("myBusiness.pdf.benchmark")}</th></tr></thead><tbody>${rows}</tbody></table></section>
<section><h2>${t("myBusiness.pdf.sixMonths")}</h2>${chart(input, t)}</section>
${
  insights.length
    ? `<section><h2>${t("myBusiness.pdf.changed")}</h2><ul>${insights.map((i) => `<li><span style="color:${i.good ? GOOD : BAD}">${i.good ? "✔" : "!"}</span> ${i.text}${i.check ? ` <span class="check">${t("myBusiness.pdf.check", { text: i.check })}</span>` : ""}</li>`).join("")}</ul></section>`
    : ""
}
${
  year.months
    ? `<section><h2>${t("myBusiness.pdf.yearly")}</h2><div class="tiles" style="margin-top:0">${tile(t("myBusiness.pdf.incomeYear", { label: incomeLabel }), lakhText(year.yearlyIncome), t("myBusiness.pdf.fromMonths", { n: year.months }))}${tile(t("myBusiness.pdf.profitYear"), lakhText(year.yearlyProfit), t("myBusiness.pdf.projection"), (year.yearlyProfit ?? 0) < 0 ? BAD : NAVY)}</div></section>`
    : ""
}
<div class="foot">
${t("myBusiness.pdf.foot", { date: escapeHtml(input.made), income: incomeLabel.toLowerCase() })}
${sources.length ? `<br>${t("myBusiness.pdf.benchmarks")}${used.some((b) => b.temporary) ? t("myBusiness.pdf.temporary") : ""}: ${escapeHtml(sources.join("; "))}. ${t("myBusiness.pdf.others")}` : ""}
</div>
</body></html>`;
}

/** "Sea-View-Resort-Nov-2026.pdf" */
export function reportFileName(company: string, month: string): string {
  const safe = company.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "Business";
  return `${safe}-${monthLabel(month, true)}-${month.slice(0, 4)}.pdf`;
}
