import { describe, expect, it } from "@jest/globals";

import { exampleMonths, KPI_SETS } from "@/features/business/kpi";
import { highlightsFor, insightsFor, lakhText, moneySummary, readBack, reportText, targetStatus, yearView } from "@/features/business/owner";

const months = {
  "2026-10": { capacity: 1000, production: 800, rejected: 16, employees: 20, sales: 50, material: 25, otherCosts: 10 },
  "2026-11": { capacity: 1000, production: 850, rejected: 51, employees: 20, sales: 55, material: 30, otherCosts: 10 },
};

describe("the dashboard from the owner's side", () => {
  it("says what was earned and what was left, against the month before", () => {
    const s = moneySummary("manufacturing", months, "2026-11");
    expect(s).toMatchObject({ income: 55, cost: 40, profit: 15, profitChange: 0 });
    expect(s.incomeChange).toBeCloseTo(10);
    expect(moneySummary("manufacturing", months, "2026-10").profitChange).toBeNull();
  });

  it("lists what to check first, with a question only for the unwelcome changes", () => {
    const list = insightsFor("manufacturing", months, "2026-11");
    expect(list[0].good).toBe(false);
    expect(list.find((i) => i.key === "rejection")).toMatchObject({ good: false, text: "Rejection rate went up from 2% to 6%." });
    expect(list.find((i) => i.key === "utilisation")).toMatchObject({ good: true, check: null });
    for (const i of list.filter((x) => !x.good)) expect(i.check).toMatch(/\?/);
    expect(insightsFor("manufacturing", months, "2026-10")).toEqual([]);
  });

  it("measures against the owner's target in the right direction", () => {
    expect(targetStatus(85, 90, { unit: "percent", better: "up" })).toEqual({ met: false, text: "5 points short of target 90%" });
    expect(targetStatus(2, 3, { unit: "percent", better: "down" })?.met).toBe(true);
    expect(targetStatus(5, 3, { unit: "percent", better: "down" })?.text).toBe("2 points above target 3%");
    expect(targetStatus(5, undefined, { unit: "percent", better: "up" })).toBeNull();
  });

  it("projects a year from the months entered", () => {
    expect(yearView("manufacturing", months, "2026-11")).toEqual({ months: 2, income: 105, profit: 30, yearlyIncome: 630, yearlyProfit: 180 });
    expect(yearView("manufacturing", {}, "2026-11").months).toBe(0);
  });

  it("reads amounts back and catches rupees typed as lakh", () => {
    expect(readBack("lakh", 12.5)).toEqual({ text: "₹12.5 L = ₹12,50,000", warning: false });
    expect(readBack("lakh", 1250000)?.warning).toBe(true);
    expect(readBack("count", null)).toBeNull();
    expect(lakhText(240)).toBe("₹2.4 Cr");
  });

  it("writes a report with every measure, and has a check for each measure of each industry", () => {
    const text = reportText("manufacturing", "Manufacturing", months, "2026-11", { rejection: 3 });
    expect(text).toContain("November 2026");
    expect(text).toContain("Left over: ₹15 L");
    expect(text).toContain("above target 3%");
    for (const k of KPI_SETS.manufacturing.kpis) expect(text).toContain(k.label);
    for (const industry of Object.keys(KPI_SETS)) {
      const six = exampleMonths(industry, "2026-11");
      const worse = insightsFor(industry, { "2026-10": six["2026-11"], "2026-11": six["2026-06"] }, "2026-11").filter((i) => !i.good);
      for (const i of worse) expect(i.check).toBeTruthy();
    }
  });
});

describe("dashboard highlights", () => {
  it("picks the best month, sales change, average and months in profit", () => {
    const h = highlightsFor("manufacturing", months, "2026-11");
    expect(h.map((x) => x.value)).toEqual(["₹15 L", "+10.0%", "₹15 L", "2 of 2"]);
    expect(highlightsFor("manufacturing", {}, "2026-11")).toEqual([]);
  });
});
