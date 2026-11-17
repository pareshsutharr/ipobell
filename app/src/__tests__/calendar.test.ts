/// <reference types="node" />
// The IPO calendar: how a month is laid out, and which IPO does what on which date.
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";

import { agenda, DATE_FIELDS, daySpoken, dayTitle, eventsByDate, gridRange, iso, kindInfo, KINDS, kindsOn, monthTitle, monthWeeks, rangeFilter, shiftMonth, WEEKDAYS } from "@/features/calendar/calendar";

const SRC = join(__dirname, "..");
const read = (...p: string[]) => readFileSync(join(SRC, ...p), "utf8");
const ipo = (over: object = {}) => ({ id: "i1", slug: "alpha", name: "Alpha Tools Ltd", display_name: "Alpha Tools", board: "sme", open_date: "2026-11-18", close_date: "2026-11-20", allotment_date: "2026-11-23", refund_date: "2026-11-25", credit_to_demat_date: "2026-11-25", listing_date: "2026-11-26", ...over });

describe("a month laid out in weeks", () => {
  it("November 2026 starts on a Sunday and needs five weeks", () => {
    const weeks = monthWeeks(2026, 10);
    expect(weeks).toHaveLength(5);
    expect(weeks[0][0]).toEqual({ date: "2026-11-01", day: 1, inMonth: true });
    expect(weeks[4][1]).toEqual({ date: "2026-11-30", day: 30, inMonth: true });
    expect(weeks[4][6]).toEqual({ date: "2026-12-05", day: 5, inMonth: false });
    expect(gridRange(2026, 10)).toEqual({ start: "2026-11-01", end: "2026-12-05" });
  });

  it("every week has seven days, every day of the month appears once, and the first column is Sunday", () => {
    for (const [y, m, days] of [[2026, 10, 30], [2026, 1, 28], [2028, 1, 29], [2026, 7, 31], [2027, 0, 31], [2026, 11, 31]] as const) {
      const weeks = monthWeeks(y, m);
      expect(weeks.length).toBeGreaterThanOrEqual(4);
      expect(weeks.length).toBeLessThanOrEqual(6);
      for (const w of weeks) {
        expect(w).toHaveLength(7);
        expect(new Date(`${w[0].date}T00:00:00Z`).getUTCDay()).toBe(0);
      }
      const inMonth = weeks.flat().filter((c) => c.inMonth);
      expect(inMonth.map((c) => c.day)).toEqual(Array.from({ length: days }, (_, i) => i + 1));
      expect(weeks.every((w) => w.some((c) => c.inMonth))).toBe(true); // no week made only of other months' days
    }
    expect(monthWeeks(2026, 1)).toHaveLength(4); // February 2026: exactly four weeks, Sunday to Saturday
    expect(monthWeeks(2026, 7)).toHaveLength(6); // August 2026 starts on a Saturday
    expect(WEEKDAYS[0]).toBe("Sun");
  });

  it("moves between months across the end of a year", () => {
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month0: 0 });
    expect(shiftMonth(2027, 0, -1)).toEqual({ year: 2026, month0: 11 });
    expect(shiftMonth(2026, 10, -13)).toEqual({ year: 2025, month0: 9 });
    expect(monthTitle(2026, 10)).toBe("November 2026");
    expect(iso(2026, 0, 5)).toBe("2026-01-05");
  });
});

describe("what happens on which date", () => {
  it("each dated step of an IPO lands on its date", () => {
    const map = eventsByDate([ipo()]);
    expect([...map.keys()].sort()).toEqual(["2026-11-18", "2026-11-20", "2026-11-23", "2026-11-25", "2026-11-26"]);
    expect(map.get("2026-11-18")?.map((e) => e.kind)).toEqual(["opens"]);
    expect(map.get("2026-11-25")?.map((e) => e.kind)).toEqual(["refund", "demat"]);
    expect(map.get("2026-11-26")?.map((e) => e.kind)).toEqual(["listing"]);
  });

  it("a missing or unreadable date gives no event, and an IPO listed twice counts once", () => {
    const map = eventsByDate([ipo({ allotment_date: null, refund_date: "soon", credit_to_demat_date: undefined }), ipo()]);
    expect([...map.values()].flat()).toHaveLength(3);
    expect(eventsByDate([]).size).toBe(0);
  });

  it("a day's events follow the life of an IPO, then the name", () => {
    const map = eventsByDate([ipo({ id: "z", name: "Zeta", display_name: "Zeta", listing_date: "2026-11-18" }), ipo({ id: "b", name: "Beta", display_name: "Beta" }), ipo()]);
    expect(map.get("2026-11-18")?.map((e) => `${e.kind}:${e.ipo.display_name}`)).toEqual(["opens:Alpha Tools", "opens:Beta", "opens:Zeta", "listing:Zeta"]);
    const mixed = eventsByDate([ipo({ id: "z", display_name: "Zeta", open_date: null, close_date: null, allotment_date: null, refund_date: null, credit_to_demat_date: null, listing_date: "2026-11-18" }), ipo()]);
    expect(mixed.get("2026-11-18")?.map((e) => e.kind)).toEqual(["opens", "listing"]);
  });

  it("the dots under a day show each kind once, in order", () => {
    const map = eventsByDate([ipo(), ipo({ id: "b", display_name: "Beta" })]);
    expect(kindsOn(map.get("2026-11-25"))).toEqual(["refund", "demat"]);
    expect(kindsOn(undefined)).toEqual([]);
  });

  it("the month's list has only that month's days, in date order", () => {
    const map = eventsByDate([ipo(), ipo({ id: "d", display_name: "Dec", open_date: "2026-12-02", close_date: "2026-12-04", allotment_date: null, refund_date: null, credit_to_demat_date: null, listing_date: null })]);
    expect(agenda(map, 2026, 10).map((d) => d.date)).toEqual(["2026-11-18", "2026-11-20", "2026-11-23", "2026-11-25", "2026-11-26"]);
    expect(agenda(map, 2026, 11).map((d) => d.date)).toEqual(["2026-12-02", "2026-12-04"]);
    expect(agenda(map, 2026, 9)).toEqual([]);
  });

  it("six kinds of event, each with a label, a line of meaning and its own colour", () => {
    expect(KINDS.map((k) => k.label)).toEqual(["Opens", "Closes", "Allotment", "Refund", "Demat credit", "Listing"]);
    expect(new Set(KINDS.map((k) => k.color)).size).toBe(6);
    for (const k of KINDS) {
      expect(k.hint.length).toBeGreaterThan(8);
      expect(k.color).toMatch(/^#[0-9A-F]{6}$/);
      expect(k.colorDark).toMatch(/^#[0-9A-F]{6}$/);
    }
    expect(kindInfo("allotment").hint).toBe("Check if you got shares");
  });

  it("titles and screen-reader text", () => {
    expect(dayTitle("2026-11-23")).toBe("Mon, 23 Nov");
    const map = eventsByDate([ipo()]);
    expect(daySpoken("2026-11-25", map.get("2026-11-25"))).toBe("Wed, 25 Nov, 2 events: refund, demat credit");
    expect(daySpoken("2026-11-18", map.get("2026-11-18"))).toBe("Wed, 18 Nov, 1 event: opens");
    expect(daySpoken("2026-11-17", undefined)).toBe("Tue, 17 Nov, nothing");
  });
});

describe("the data and the screen", () => {
  it("asks the server for IPOs with any dated step inside the days shown", () => {
    expect(DATE_FIELDS).toEqual(["open_date", "close_date", "allotment_date", "refund_date", "credit_to_demat_date", "listing_date"]);
    const f = rangeFilter("2026-11-01", "2026-12-05");
    expect(f.split("),and(")).toHaveLength(6);
    expect(f).toContain("and(open_date.gte.2026-11-01,open_date.lte.2026-12-05)");
    expect(f).toContain("and(listing_date.gte.2026-11-01,listing_date.lte.2026-12-05)");
    const api = read("features", "calendar", "api.ts");
    for (const field of DATE_FIELDS) expect(api).toContain(field);
  });

  it("the home screen has a Calendar chip that opens it", () => {
    expect(read("app", "(tabs)", "(home)", "index.tsx")).toContain('<FilterChip label="Calendar" icon="calendar-outline" onPress={() => router.push("/calendar")} />');
  });

  it("the screen has month arrows, a legend, a way back to today, and opens the IPO from an event", () => {
    const screen = read("app", "(tabs)", "(home,watchlist,allotment,profile,business)", "calendar.tsx");
    for (const piece of ['accessibilityLabel="Previous month"', 'accessibilityLabel="Next month"', 'accessibilityLabel="Go to today"', "{KINDS.map((k) => (", 'pathname: "/ipo/[slug]"', "Earlier this month", "Dates come from the offer documents"]) expect(screen).toContain(piece);
    // every day of the month can be tapped and read out
    expect(screen).toContain("accessibilityLabel={daySpoken(c.date, events)}");
  });
});
