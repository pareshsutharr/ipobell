/// <reference types="node" />
import { describe, expect, it, jest } from "@jest/globals";
import * as fs from "fs";
import * as path from "path";

import {
  buildSummary,
  chartBars,
  entryProblem,
  lastCompletedQuarter,
  pctChange,
  quarterChoices,
  quarterFromIndex,
  quarterIndex,
  quarterLabel,
  quarterMonths,
  quarterOf,
  quarterShort,
  sanitizeEntries,
  toEntry,
  trackerMessage,
  trackerPayload,
  trailingTwelveMonths,
  withEntry,
  withoutEntry,
  TRACKER_YEARS_BACK,
  type EntryInput,
  type QuarterEntry,
} from "@/features/business/tracker";
import { classifyTrackerError, quarterRow } from "@/features/business/trackerApi";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/auth/hooks", () => ({ useUserId: () => null }));

const q = (fy: number, quarter: 1 | 2 | 3 | 4, revenue: number, pat: number, extra: Partial<QuarterEntry> = {}): QuarterEntry => ({ fy, quarter, revenue, pat, ebitda: null, netWorth: null, debt: null, ...extra });
const TODAY = "2026-11-19"; // inside Q3 FY 2026-27, so the last finished quarter is Q2 FY 2026-27

describe("quarters of the Indian financial year", () => {
  it("places a date in its quarter", () => {
    expect(quarterOf("2026-04-01")).toEqual({ fy: 2027, quarter: 1 });
    expect(quarterOf("2026-06-30")).toEqual({ fy: 2027, quarter: 1 });
    expect(quarterOf("2026-07-01")).toEqual({ fy: 2027, quarter: 2 });
    expect(quarterOf("2026-09-30")).toEqual({ fy: 2027, quarter: 2 });
    expect(quarterOf("2026-10-01")).toEqual({ fy: 2027, quarter: 3 });
    expect(quarterOf("2026-12-31")).toEqual({ fy: 2027, quarter: 3 });
    expect(quarterOf("2027-01-01")).toEqual({ fy: 2027, quarter: 4 });
    expect(quarterOf("2027-03-31")).toEqual({ fy: 2027, quarter: 4 });
  });

  it("knows the last finished quarter, across a financial year end too", () => {
    expect(lastCompletedQuarter(TODAY)).toEqual({ fy: 2027, quarter: 2 });
    expect(lastCompletedQuarter("2026-04-01")).toEqual({ fy: 2026, quarter: 4 });
    expect(lastCompletedQuarter("2026-03-31")).toEqual({ fy: 2026, quarter: 3 });
  });

  it("counts quarters on one line and back again", () => {
    for (const ref of [{ fy: 2027, quarter: 1 }, { fy: 2027, quarter: 4 }, { fy: 2026, quarter: 3 }] as const) {
      expect(quarterFromIndex(quarterIndex(ref))).toEqual(ref);
    }
    expect(quarterIndex({ fy: 2027, quarter: 1 }) - quarterIndex({ fy: 2026, quarter: 4 })).toBe(1);
  });

  it("names a quarter in words", () => {
    expect(quarterLabel({ fy: 2027, quarter: 2 })).toBe("Q2 FY 2026-27");
    expect(quarterLabel({ fy: 2100, quarter: 1 })).toBe("Q1 FY 2099-00");
    expect(quarterShort({ fy: 2027, quarter: 2 })).toBe("Q2 '27");
    expect(quarterMonths({ fy: 2027, quarter: 1 })).toBe("Apr to Jun 2026");
    expect(quarterMonths({ fy: 2027, quarter: 2 })).toBe("Jul to Sep 2026");
    expect(quarterMonths({ fy: 2027, quarter: 3 })).toBe("Oct to Dec 2026");
    expect(quarterMonths({ fy: 2027, quarter: 4 })).toBe("Jan to Mar 2027");
  });

  it("offers only finished quarters of the last three years, newest first", () => {
    const choices = quarterChoices(TODAY, [q(2027, 1, 10, 1)]);
    expect(choices).toHaveLength(TRACKER_YEARS_BACK * 4);
    expect(choices[0]).toMatchObject({ fy: 2027, quarter: 2, label: "Q2 FY 2026-27", filled: false });
    expect(choices[1]).toMatchObject({ fy: 2027, quarter: 1, filled: true });
    expect(choices[choices.length - 1]).toMatchObject({ fy: 2024, quarter: 3 });
  });
});

describe("what is read from the server", () => {
  it("keeps good rows, oldest first, one per quarter", () => {
    const rows = [
      { fy: 2027, quarter: 2, revenue: "12.50", pat: "1.20", ebitda: null, net_worth: "18", debt: "6" },
      { fy: 2027, quarter: 1, revenue: 10, pat: -0.5, ebitda: 1.5, net_worth: null, debt: null },
      { fy: 2027, quarter: 1, revenue: 11, pat: 0.4, ebitda: null, net_worth: null, debt: null },
    ];
    expect(sanitizeEntries(rows)).toEqual([q(2027, 1, 11, 0.4), q(2027, 2, 12.5, 1.2, { netWorth: 18, debt: 6 })]);
  });

  it("drops junk", () => {
    expect(sanitizeEntries(null)).toEqual([]);
    expect(sanitizeEntries("x")).toEqual([]);
    expect(sanitizeEntries([null, 5, { fy: 2027, quarter: 5, revenue: 1, pat: 1 }, { fy: 1999, quarter: 1, revenue: 1, pat: 1 }, { fy: 2027, quarter: 1, revenue: -1, pat: 1 }, { fy: 2027, quarter: 1, revenue: 1 }, { fy: 2027.5, quarter: 1, revenue: 1, pat: 1 }])).toEqual([]);
  });

  it("treats a negative borrowing as not given", () => {
    expect(sanitizeEntries([{ fy: 2027, quarter: 1, revenue: 1, pat: 0, debt: -3 }])[0].debt).toBeNull();
  });
});

describe("what can be saved", () => {
  const ok: EntryInput = { quarter: { fy: 2027, quarter: 2 }, revenue: 12.5, pat: 1.2, ebitda: null, netWorth: null, debt: null };

  it("accepts a finished quarter with revenue and profit", () => {
    expect(entryProblem(ok, TODAY)).toBeNull();
    expect(entryProblem({ ...ok, pat: -3 }, TODAY)).toBeNull(); // a loss is a valid figure
    expect(entryProblem({ ...ok, revenue: 0, pat: 0 }, TODAY)).toBeNull();
    expect(toEntry(ok)).toEqual(q(2027, 2, 12.5, 1.2));
  });

  it("says what is wrong, one thing at a time", () => {
    expect(entryProblem({ ...ok, quarter: null }, TODAY)).toBe("quarter");
    expect(entryProblem({ ...ok, quarter: { fy: 2027, quarter: 3 } }, TODAY)).toBe("future"); // the current quarter has not ended
    expect(entryProblem({ ...ok, quarter: { fy: 2028, quarter: 1 } }, TODAY)).toBe("future");
    expect(entryProblem({ ...ok, quarter: { fy: 2024, quarter: 2 } }, TODAY)).toBe("too_old");
    expect(entryProblem({ ...ok, quarter: { fy: 2024, quarter: 3 } }, TODAY)).toBeNull(); // the oldest quarter offered
    expect(entryProblem({ ...ok, revenue: null }, TODAY)).toBe("revenue");
    expect(entryProblem({ ...ok, revenue: -1 }, TODAY)).toBe("revenue");
    expect(entryProblem({ ...ok, pat: null }, TODAY)).toBe("pat");
    expect(entryProblem({ ...ok, revenue: 200000, pat: 1 }, TODAY)).toBe("too_large");
    expect(entryProblem({ ...ok, ebitda: 13 }, TODAY)).toBe("ebitda_over_revenue");
    expect(entryProblem({ ...ok, pat: 13 }, TODAY)).toBe("pat_over_revenue");
  });

  it("every quarter offered in the picker can be saved", () => {
    for (const c of quarterChoices(TODAY, [])) expect(entryProblem({ ...ok, quarter: c }, TODAY)).toBeNull();
  });

  it("adds, replaces and removes without changing the list it was given", () => {
    const list = [q(2027, 1, 10, 1)];
    const added = withEntry(list, q(2026, 4, 9, 1));
    expect(added.map(quarterLabel)).toEqual(["Q4 FY 2025-26", "Q1 FY 2026-27"]);
    expect(withEntry(added, q(2027, 1, 11, 2))).toEqual([q(2026, 4, 9, 1), q(2027, 1, 11, 2)]);
    expect(withoutEntry(added, { fy: 2026, quarter: 4 })).toEqual(list);
    expect(list).toEqual([q(2027, 1, 10, 1)]);
  });

  it("sends the server the column names it has", () => {
    expect(quarterRow("u1", q(2027, 2, 12.5, 1.2, { netWorth: 18, debt: 6, ebitda: 2 }))).toEqual({ user_id: "u1", fy: 2027, quarter: 2, revenue: 12.5, pat: 1.2, ebitda: 2, net_worth: 18, debt: 6 });
  });
});

describe("the trend", () => {
  it("gives a change only from a positive starting figure", () => {
    expect(pctChange(10, 12)).toBe(20);
    expect(pctChange(10, 8)).toBe(-20);
    expect(pctChange(3, 4)).toBe(33.3);
    expect(pctChange(0, 5)).toBeNull();
    expect(pctChange(-2, 5)).toBeNull(); // from a loss to a profit is not a percentage
    expect(pctChange(null, 5)).toBeNull();
    expect(pctChange(5, undefined)).toBeNull();
  });

  it("adds up the last twelve months only when all four quarters are there", () => {
    const four = [q(2026, 3, 8, 0.8, { ebitda: 1 }), q(2026, 4, 9, 0.9, { ebitda: 1 }), q(2027, 1, 10, 1, { ebitda: 1 }), q(2027, 2, 13, 1.3, { ebitda: 2 })];
    const t = trailingTwelveMonths(four, { fy: 2027, quarter: 2 });
    expect(t).toMatchObject({ revenue: 40, pat: 4, ebitda: 5, patMarginPct: 10 });
    expect(trailingTwelveMonths(four.slice(1), { fy: 2027, quarter: 2 })).toBeNull();
    expect(trailingTwelveMonths([four[0], four[1], four[3]], { fy: 2027, quarter: 2 })).toBeNull(); // a gap
    expect(trailingTwelveMonths([{ ...four[0], ebitda: null }, ...four.slice(1)], { fy: 2027, quarter: 2 })?.ebitda).toBeNull();
  });

  it("does not let decimal rounding leak into totals", () => {
    const four = [q(2026, 3, 0.1, 0.1), q(2026, 4, 0.2, 0.2), q(2027, 1, 0.3, 0.1), q(2027, 2, 0.1, 0.2)];
    expect(trailingTwelveMonths(four, { fy: 2027, quarter: 2 })).toMatchObject({ revenue: 0.7, pat: 0.6 });
  });

  it("summarises with nothing entered", () => {
    const s = buildSummary([], TODAY);
    expect(s.latest).toBeNull();
    expect(s.due).toEqual({ fy: 2027, quarter: 2 });
    expect(s.missing).toEqual([]);
    expect(s.streak).toBe(0);
    expect(trackerMessage(s)).toBe("Financial tracker: no quarters entered yet.");
    expect(trackerPayload([], s)).toEqual({ "Quarters entered": 0 });
  });

  it("summarises two years of quarters", () => {
    const entries = [
      q(2026, 1, 8, 0.6), q(2026, 2, 9, 0.7), q(2026, 3, 10, 0.8), q(2026, 4, 11, 0.9),
      q(2027, 1, 10, 1), q(2027, 2, 12, 1.2, { ebitda: 3, netWorth: 20, debt: 5 }),
    ];
    const s = buildSummary(entries, TODAY);
    expect(s.latest).toEqual(entries[5]);
    expect(s.revenueQoQ).toBe(20);
    expect(s.revenueYoY).toBe(33.3); // 9 → 12
    expect(s.patYoY).toBe(71.4); // 0.7 → 1.2
    expect(s.patMarginPct).toBe(10);
    expect(s.ebitdaMarginPct).toBe(25);
    expect(s.debtToEquity).toBe(0.25);
    expect(s.trailing).toMatchObject({ revenue: 43, pat: 3.9 });
    expect(s.trailingRevenueGrowth).toBeNull(); // needs eight quarters in a row
    expect(s.missing).toEqual([]);
    expect(s.due).toBeNull();
    expect(s.streak).toBe(6);
    expect(trackerMessage(s)).toBe("Financial tracker: Q2 FY 2026-27 revenue ₹12 Cr, PAT ₹1.2 Cr | revenue +33.3% vs last year | last 12 months revenue ₹43 Cr, PAT ₹3.9 Cr");
    expect(trackerPayload(entries, s)).toEqual({ "Quarters entered": 6, "Latest quarter": "Q2 FY 2026-27", "Latest revenue": "₹12 Cr", "Latest PAT": "₹1.2 Cr", "Revenue vs last year": "+33.3%", "Last 12 months revenue": "₹43 Cr", "Last 12 months PAT": "₹3.9 Cr", "Debt to equity": "0.25x" });
  });

  it("compares twelve months with the twelve before when eight quarters are in a row", () => {
    const entries = [q(2025, 3, 5, 0.5), q(2025, 4, 5, 0.5), q(2026, 1, 5, 0.5), q(2026, 2, 5, 0.5), q(2026, 3, 6, 0.6), q(2026, 4, 6, 0.6), q(2027, 1, 6, 0.6), q(2027, 2, 6, 0.6)];
    expect(buildSummary(entries, TODAY).trailingRevenueGrowth).toBe(20);
  });

  it("lists the quarters that are missing and the one that is due", () => {
    const s = buildSummary([q(2026, 3, 10, 1), q(2027, 1, 12, 1)], TODAY);
    expect(s.missing.map(quarterLabel)).toEqual(["Q4 FY 2025-26", "Q2 FY 2026-27"]);
    expect(s.due).toEqual({ fy: 2027, quarter: 2 });
    expect(s.streak).toBe(1);
    expect(s.trailing).toBeNull();
    expect(s.revenueQoQ).toBeNull(); // the quarter before is missing, so there is nothing to compare with
    expect(s.debtToEquity).toBeNull();
  });

  it("gives no debt to equity when net worth is zero or negative", () => {
    expect(buildSummary([q(2027, 2, 10, 1, { netWorth: 0, debt: 5 })], TODAY).debtToEquity).toBeNull();
    expect(buildSummary([q(2027, 2, 10, 1, { netWorth: -4, debt: 5 })], TODAY).debtToEquity).toBeNull();
  });

  it("draws bars on one scale and marks a loss", () => {
    const bars = chartBars([q(2026, 4, 5, -1), q(2027, 1, 10, 2), q(2027, 2, 20, 4)]);
    expect(bars.map((b) => b.label)).toEqual(["Q4 '26", "Q1 '27", "Q2 '27"]);
    expect(bars.map((b) => b.revenueHeight)).toEqual([0.25, 0.5, 1]);
    expect(bars.map((b) => b.patHeight)).toEqual([0.05, 0.1, 0.2]);
    expect(bars.map((b) => b.loss)).toEqual([true, false, false]);
    expect(chartBars([])).toEqual([]);
    expect(chartBars([q(2027, 2, 0, 0)])[0]).toMatchObject({ revenueHeight: 0, patHeight: 0 });
    const ten = Array.from({ length: 10 }, (_, i) => ({ ...quarterFromIndex(quarterIndex({ fy: 2025, quarter: 1 }) + i), revenue: i + 1, pat: 0, ebitda: null, netWorth: null, debt: null }));
    expect(chartBars(ten)).toHaveLength(8);
    expect(chartBars(ten)[7].revenue).toBe(10);
  });
});

describe("server errors", () => {
  it("tells apart not set up, signed out, offline and the rest", () => {
    expect(classifyTrackerError({ code: "PGRST205", message: "Could not find the table 'public.business_quarters' in the schema cache" })).toBe("not_set_up");
    expect(classifyTrackerError({ code: "42P01", message: 'relation "public.business_quarters" does not exist' })).toBe("not_set_up");
    expect(classifyTrackerError({ message: "JWT expired" })).toBe("signed_out");
    expect(classifyTrackerError({ code: "42501", message: "new row violates row-level security policy" })).toBe("signed_out");
    expect(classifyTrackerError({ message: "Network request failed" })).toBe("offline");
    expect(classifyTrackerError({ code: "23514", message: "check constraint" })).toBe("failed");
    expect(classifyTrackerError(null)).toBe("failed");
  });
});

describe("where it is wired in", () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");

  it("has a card on the Get Listed tab that opens the screen", () => {
    expect(read("app", "(tabs)", "(business)", "business.tsx")).toContain('router.push("/business/tracker")');
    expect(fs.existsSync(path.join(__dirname, "..", "app", "(tabs)", "(home,watchlist,allotment,profile,business)", "business", "tracker.tsx"))).toBe(true);
  });

  it("the app's limits match the database's", () => {
    const sql = fs.readFileSync(path.join(__dirname, "..", "..", "..", "supabase", "migrations", "20261119000100_business_quarters.sql"), "utf8");
    expect(sql).toContain("check (fy between 2015 and 2100)");
    expect(sql).toContain("check (revenue >= 0 and revenue <= 100000)");
    expect(read("features", "business", "tracker.ts")).toContain("TRACKER_MAX_AMOUNT = 100000");
  });

  it("the screen says the figures are private and when they are sent", () => {
    // The wording lives in the My Business language file; the screen shows it by key.
    const screen = read("app", "(tabs)", "(home,watchlist,allotment,profile,business)", "business", "tracker.tsx") + read("lib", "i18n", "areas", "myBusiness.ts");
    expect(screen).toContain("Only you can see these figures.");
    expect(screen).toContain("sent to our team only if you book a call from this screen");
    expect(screen).not.toMatch(/guarantee|eligible for an IPO|you qualify/i);
  });
});
