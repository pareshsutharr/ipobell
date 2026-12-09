import { describe, expect, it } from "@jest/globals";

import { briefing, streakOf, trendsFor, whatIf } from "@/features/business/analysis";
import { exampleMonths, KPI_SETS } from "@/features/business/kpi";

const factory = (rejected: number, sales: number) => ({ capacity: 1000, production: 800, rejected, employees: 20, sales, material: 25, otherCosts: 10 });
const months = { "2026-08": factory(8, 44), "2026-09": factory(16, 46), "2026-10": factory(24, 48), "2026-11": factory(32, 55) };

describe("what the dashboard tells an owner", () => {
  it("briefs the month in plain words, with targets only when set", () => {
    const lines = briefing("manufacturing", months, "2026-11", { rejection: 3 });
    expect(lines[0]).toBe("In November 2026 you made a profit of ₹20 L on sales of ₹55 L, ₹7 L better than Oct.");
    expect(lines.some((l) => l.startsWith("Good news: "))).toBe(true);
    expect(lines.some((l) => l.startsWith("Look at: "))).toBe(true);
    expect(lines[lines.length - 1]).toBe("0 of your 1 target is met.");
    expect(briefing("manufacturing", {}, "2026-11", {})).toEqual(["Add sales and expenses for November 2026 to see your profit."]);
  });

  it("flags only moves that held for three months, the unwelcome first", () => {
    const trends = trendsFor("manufacturing", months, "2026-11");
    expect(trends.find((t) => t.key === "rejection")).toMatchObject({ good: false, text: "Rejection rate has risen three months in a row, from 1% to 4%." });
    expect(trends[0].good).toBe(false);
    expect(trends[trends.length - 1].good).toBe(true); // the margin kept rising
    expect(trends.find((t) => t.key === "utilisation")).toBeUndefined(); // unchanged
    expect(trendsFor("manufacturing", months, "2026-10")).toEqual([]); // not four months yet
    for (const industry of Object.keys(KPI_SETS)) expect(Array.isArray(trendsFor(industry, exampleMonths(industry, "2026-11"), "2026-11"))).toBe(true);
  });

  it("does the what-if arithmetic", () => {
    expect(whatIf(100, 80, 5, 0)).toEqual({ profit: 25, more: 5, yearly: 60 });
    expect(whatIf(100, 80, 0, -10)).toEqual({ profit: 28, more: 8, yearly: 96 });
    expect(whatIf(null, 80, 5, 0)).toBeNull();
  });

  it("counts the months kept up without a gap", () => {
    expect(streakOf(months)).toBe(4);
    expect(streakOf({ "2026-08": {}, "2026-10": {}, "2026-11": {} })).toBe(2);
    expect(streakOf({})).toBe(0);
  });
});
