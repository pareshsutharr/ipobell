/// <reference types="node" />
// The countdown strip on an IPO row, and the watchlist icon (a bookmark, so stars mean rating only).
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";

import { durationText, ipoCountdown, istDay, istInstant } from "@/features/ipos/countdown";

const at = (ist: string) => Date.parse(`${ist}:00+05:30`); // "2026-11-18T10:17"
const ipo = (o: Partial<Parameters<typeof ipoCountdown>[0]>) => ({ status: "upcoming" as const, open_date: null, close_date: null, allotment_date: null, listing_date: null, dates_tba: false, ...o });
const SRC = join(__dirname, "..");

describe("how long is left", () => {
  it("reads as a person would say it", () => {
    const H = 3600_000, M = 60_000;
    expect(durationText(25 * H)).toBe("1 day 1 hr");
    expect(durationText(24 * H)).toBe("1 day");
    expect(durationText(47 * H + 59 * M)).toBe("1 day 23 hr");
    expect(durationText(3 * H + 20 * M)).toBe("3 hr 20 min");
    expect(durationText(2 * H)).toBe("2 hr");
    expect(durationText(12 * M + 40_000)).toBe("12 min");
    expect(durationText(30_000)).toBe("under a minute");
    expect(durationText(2 * 24 * H + 3 * H)).toBe("2 days");
    expect(durationText(2 * 24 * H + 13 * H)).toBe("3 days");
    expect(durationText(6 * 24 * H)).toBe("6 days");
  });

  it("uses India time whatever the phone's own time zone is", () => {
    expect(istInstant("2026-11-19", "10:00")).toBe(Date.parse("2026-11-19T04:30:00Z"));
    expect(istDay(Date.parse("2026-11-18T19:00:00Z"))).toBe("2026-11-19"); // already the 19th in India
    expect(istDay(Date.parse("2026-11-18T18:00:00Z"))).toBe("2026-11-18");
  });
});

describe("before opening: green", () => {
  it("opens tomorrow at 10 am, seen at 9 am today: 1 day 1 hr", () => {
    expect(ipoCountdown(ipo({ open_date: "2026-11-19", close_date: "2026-11-23" }), at("2026-11-18T09:00"))).toMatchObject({ kind: "opens", tone: "gain", text: "Opens in 1 day 1 hr", when: "Thu 19 Nov, 10:00 am", icon: "time-outline" });
  });

  it("one hour before, then minutes, then 'Opening now' until the feed marks it open", () => {
    const row = ipo({ open_date: "2026-11-18" });
    expect(ipoCountdown(row, at("2026-11-18T09:00"))?.text).toBe("Opens in 1 hr");
    expect(ipoCountdown(row, at("2026-11-18T09:48"))?.text).toBe("Opens in 12 min");
    expect(ipoCountdown(row, at("2026-11-18T10:17"))).toMatchObject({ text: "Opening now", tone: "gain" });
  });

  it("nothing when dates are not announced, far away, missing, or already past", () => {
    expect(ipoCountdown(ipo({ open_date: "2026-11-19", dates_tba: true }), at("2026-11-18T09:00"))).toBeNull();
    expect(ipoCountdown(ipo({ open_date: "2026-12-10" }), at("2026-11-18T09:00"))).toBeNull();
    expect(ipoCountdown(ipo({}), at("2026-11-18T09:00"))).toBeNull();
    expect(ipoCountdown(ipo({ open_date: "2026-11-10" }), at("2026-11-18T09:00"))).toBeNull();
    expect(ipoCountdown(ipo({ open_date: "2026-11-25" }), at("2026-11-18T09:00"))?.text).toBe("Opens in 7 days"); // the last day it shows
    expect(ipoCountdown(ipo({ open_date: "2026-11-26" }), at("2026-11-18T09:00"))).toBeNull();
  });
});

describe("while open: amber, then red in the last hours", () => {
  const row = ipo({ status: "open", open_date: "2026-11-18", close_date: "2026-11-20" });
  it("counts to 5 pm on the closing day", () => {
    expect(ipoCountdown(row, at("2026-11-18T11:00"))).toMatchObject({ kind: "closes", tone: "warning", text: "Closes in 2 days", when: "Fri 20 Nov, 5:00 pm", icon: "hourglass-outline" });
    expect(ipoCountdown(row, at("2026-11-19T15:00"))).toMatchObject({ text: "Closes in 1 day 2 hr", tone: "warning" });
    expect(ipoCountdown(row, at("2026-11-20T10:59"))).toMatchObject({ text: "Closes in 6 hr 1 min", tone: "warning" });
  });
  it("turns red with six hours or less to go, and says when bidding has closed", () => {
    expect(ipoCountdown(row, at("2026-11-20T11:00"))).toMatchObject({ text: "Closes in 6 hr", tone: "loss" });
    expect(ipoCountdown(row, at("2026-11-20T16:35"))).toMatchObject({ text: "Closes in 25 min", tone: "loss" });
    expect(ipoCountdown(row, at("2026-11-20T17:30"))).toMatchObject({ text: "Bidding has closed", tone: "loss" });
    expect(ipoCountdown(row, at("2026-11-21T09:00"))).toBeNull();
  });
});

describe("after closing: blue, allotment first and then listing", () => {
  const row = ipo({ status: "closed", close_date: "2026-11-20", allotment_date: "2026-11-23", listing_date: "2026-11-25" });
  it("allotment is counted in days, because it has no fixed time", () => {
    expect(ipoCountdown(row, at("2026-11-21T12:00"))).toMatchObject({ kind: "allotment", tone: "info", text: "Allotment in 2 days", when: "Mon 23 Nov", icon: "ribbon-outline" });
    expect(ipoCountdown(row, at("2026-11-22T12:00"))?.text).toBe("Allotment tomorrow");
    expect(ipoCountdown(row, at("2026-11-23T08:00"))?.text).toBe("Allotment today");
  });
  it("then the listing at 10 am", () => {
    expect(ipoCountdown(row, at("2026-11-24T09:00"))).toMatchObject({ kind: "lists", tone: "info", text: "Lists in 1 day 1 hr", when: "Wed 25 Nov, 10:00 am", icon: "trending-up-outline" });
    expect(ipoCountdown(row, at("2026-11-25T09:15"))?.text).toBe("Lists in 45 min");
    expect(ipoCountdown(row, at("2026-11-25T10:30"))?.text).toBe("Listing today");
    expect(ipoCountdown(ipo({ status: "closed", listing_date: "2026-11-25" }), at("2026-11-24T09:00"))?.kind).toBe("lists");
  });
  it("a listed IPO has no strip", () => {
    expect(ipoCountdown(ipo({ status: "listed", listing_date: "2026-11-18" }), at("2026-11-18T09:00"))).toBeNull();
  });
});

describe("on the row", () => {
  const card = readFileSync(join(SRC, "features", "ipos", "components", "IpoCard.tsx"), "utf8");
  it("the strip is the first thing in the row, across its full width, and the small status line does not repeat it", () => {
    expect(card.indexOf("<CountdownStrip countdown={countdown} />")).toBeGreaterThan(0);
    expect(card.indexOf("<CountdownStrip")).toBeLessThan(card.indexOf("<CompanyLogo"));
    expect(card).toContain("{countdown ? t(`status.${ipo.status}`) : statusLabel(ipo)}");
  });

  it("an IPO with a countdown is a box whose border has the colour of its header", () => {
    expect(card).toContain('const box = useToneColors(countdown?.tone ?? "neutral");');
    // the box itself is filled with the colour and the white body sits inside it: no drawn border, so no gap
    expect(card).toContain("backgroundColor: box.fg");
    expect(card).not.toContain("borderColor: box.fg");
    expect(card).toContain('box: { marginVertical: 7, borderRadius: 14, overflow: "hidden" }');
    expect(card).toContain("marginHorizontal: BORDER, marginBottom: BORDER, borderBottomLeftRadius: 14 - BORDER");
    const strip = readFileSync(join(SRC, "features", "ipos", "components", "CountdownStrip.tsx"), "utf8");
    expect(strip).toContain("backgroundColor: tone.fg"); // the same colour as the border
    expect(strip).not.toContain("borderRadius"); // the box clips it, so header and border meet cleanly
  });

  it("the watchlist uses a bookmark everywhere; a star now only ever means a rating", () => {
    const files = ["features/ipos/components/IpoCard.tsx", "features/ipos/components/detail/DetailHeader.tsx", "app/(tabs)/_layout.tsx", "app/(tabs)/(profile)/profile.tsx", "app/(tabs)/(home,watchlist,allotment,profile,business)/watchlist.tsx"];
    for (const f of files) {
      const text = readFileSync(join(SRC, f), "utf8");
      expect(text).toContain("bookmark");
      expect(text).not.toMatch(/"star(-outline)?"/);
    }
    expect(readFileSync(join(SRC, "features", "insights", "components", "RatingBox.tsx"), "utf8")).toContain('name="star"');
  });
});
