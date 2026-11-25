import { describe, expect, it } from "@jest/globals";

import { ipoCountdown } from "@/features/ipos/countdown";
import { countdownColors, countdownStage, STAGE_COLORS } from "@/features/ipos/countdownColors";

const HOUR = 60 * 60 * 1000;
const at = (s: string) => Date.parse(`${s}:00+05:30`);
const ipo = (o: Record<string, unknown>) => ({ status: "open", open_date: "2026-11-19", close_date: "2026-11-23", allotment_date: "2026-11-24", listing_date: "2026-11-26", dates_tba: false, ...o }) as Parameters<typeof ipoCountdown>[0];

describe("the colour of the strip shows the stage", () => {
  it("upcoming is blue, allotment violet, listing teal", () => {
    expect(countdownStage({ kind: "opens", code: "opensIn", leftMs: 5 * HOUR })).toBe("upcoming");
    expect(countdownStage({ kind: "allotment", code: "allotmentToday" })).toBe("allotment");
    expect(countdownStage({ kind: "lists", code: "listsIn", leftMs: HOUR })).toBe("listing");
    expect(STAGE_COLORS.upcoming.color).toBe("#1D4ED8");
  });
  it("open is green until the last day, then orange, then red in the last hour", () => {
    expect(countdownStage({ kind: "closes", code: "closesIn", leftMs: 30 * HOUR })).toBe("open");
    expect(countdownStage({ kind: "closes", code: "closesIn", leftMs: 24 * HOUR })).toBe("closing");
    expect(countdownStage({ kind: "closes", code: "closesIn", leftMs: 3.5 * HOUR })).toBe("closing");
    expect(countdownStage({ kind: "closes", code: "closesIn", leftMs: HOUR })).toBe("lastHour");
    expect(countdownStage({ kind: "closes", code: "biddingClosed" })).toBe("biddingClosed");
  });
  it("works on real countdowns", () => {
    expect(countdownColors(ipoCountdown(ipo({}), at("2026-11-21T11:00"))!).stage).toBe("open");
    expect(countdownColors(ipoCountdown(ipo({}), at("2026-11-23T13:33"))!).stage).toBe("closing");
    expect(countdownColors(ipoCountdown(ipo({}), at("2026-11-23T16:30"))!).stage).toBe("lastHour");
    expect(countdownColors(ipoCountdown(ipo({ status: "upcoming", open_date: "2026-11-25", close_date: "2026-11-27" }), at("2026-11-23T12:00"))!).stage).toBe("upcoming");
  });
  it("every stage has its own colour; the strip is a pale wash with the words in that colour", () => {
    const all = Object.values(STAGE_COLORS).map((c) => c.color);
    expect(new Set(all).size).toBe(all.length);
    const closing = countdownColors({ kind: "closes", code: "closesIn", leftMs: 3 * HOUR });
    expect(closing).toEqual({ stage: "closing", bg: "rgba(194,80,10,0.1)", ink: "#C2500A" });
    expect(countdownColors({ kind: "closes", code: "closesIn", leftMs: 3 * HOUR }, true).ink).toBe("#FDA35B");
  });
});
