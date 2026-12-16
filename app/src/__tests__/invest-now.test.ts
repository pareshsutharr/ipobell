/// <reference types="node" />
// "Invest now": when it is shown, where it goes, and the broker remembered on the phone.
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";

const mockStore: Record<string, string> = {};
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => mockStore[k] ?? null),
    setItem: jest.fn(async (k: string, v: string) => void (mockStore[k] = v)),
    removeItem: jest.fn(async (k: string) => void delete mockStore[k]),
  },
}));

// eslint-disable-next-line import/first
import { useBrokerChoice } from "@/features/ipos/brokerChoice";
// eslint-disable-next-line import/first
import { BROKERS, BROKERS_NOTE, canInvestNow, findBroker, investLabel, orderBrokers } from "@/features/ipos/brokers";
// eslint-disable-next-line import/first
import { en } from "@/lib/i18n/en";

const at = (ist: string) => Date.parse(`${ist}:00+05:30`);
const SRC = join(__dirname, "..");
const read = (f: string) => readFileSync(join(SRC, f), "utf8");

describe("when the button is shown", () => {
  const open = { status: "open", open_date: "2026-11-18", close_date: "2026-11-20", dates_tba: false };
  it("while the issue is open, until 5 pm on its last day", () => {
    expect(canInvestNow(open, at("2026-11-18T11:00"))).toBe(true);
    expect(canInvestNow(open, at("2026-11-20T16:59"))).toBe(true);
    expect(canInvestNow(open, at("2026-11-20T17:00"))).toBe(false);
    expect(canInvestNow({ ...open, close_date: null }, at("2026-11-25T12:00"))).toBe(true); // open with no closing date in the feed
  });
  it("on the opening day after 10 am, even if the feed has not yet marked it open", () => {
    const upcoming = { ...open, status: "upcoming" };
    expect(canInvestNow(upcoming, at("2026-11-18T09:59"))).toBe(false);
    expect(canInvestNow(upcoming, at("2026-11-18T10:17"))).toBe(true);
    expect(canInvestNow({ ...upcoming, open_date: "2026-11-19" }, at("2026-11-18T10:17"))).toBe(false);
    expect(canInvestNow({ ...upcoming, dates_tba: true }, at("2026-11-18T10:17"))).toBe(false);
    expect(canInvestNow({ ...upcoming, close_date: null }, at("2026-11-18T10:17"))).toBe(false);
  });
  it("never on a closed or listed IPO", () => {
    expect(canInvestNow({ ...open, status: "closed" }, at("2026-11-19T11:00"))).toBe(false);
    expect(canInvestNow({ ...open, status: "listed" }, at("2026-11-19T11:00"))).toBe(false);
  });
});

describe("the person's own broker", () => {
  it("is shown right after the preferred broker; the others stay A to Z; nobody is listed twice", () => {
    expect(orderBrokers(null)).toEqual(BROKERS);
    expect(orderBrokers("not-a-broker")).toEqual(BROKERS);
    const mine = orderBrokers("upstox");
    expect(mine.slice(0, 2).map((b) => b.id)).toEqual(["growth-avenues", "upstox"]);
    expect(mine).toHaveLength(BROKERS.length);
    expect(mine.slice(2)).toEqual(BROKERS.filter((b) => b.id !== "upstox" && b.id !== "growth-avenues"));
    expect(orderBrokers("growth-avenues")).toEqual(BROKERS);
  });
  it("the button names it, so the person knows where the tap goes", () => {
    expect(investLabel(null)).toBe("Invest now");
    expect(investLabel(findBroker("groww"))).toBe("Invest now · Groww");
  });
  it("the note still says we are not a broker, and that the saved one is the person's own pick", () => {
    expect(BROKERS_NOTE).toMatch(/not a broker and does not place orders/);
    expect(BROKERS_NOTE).toMatch(/We remember the broker you pick on this phone and show it as your broker/);
    expect(BROKERS_NOTE).toMatch(/not paid by them/);
  });
});

describe("remembered on the phone", () => {
  beforeEach(() => {
    for (const k of Object.keys(mockStore)) delete mockStore[k];
    useBrokerChoice.setState({ hydrated: false, brokerId: null });
  });
  it("saving, reading back after a restart, and forgetting", async () => {
    useBrokerChoice.getState().save("zerodha");
    expect(useBrokerChoice.getState().brokerId).toBe("zerodha");
    expect(mockStore["ipobell.broker.v1"]).toBe("zerodha");
    useBrokerChoice.setState({ hydrated: false, brokerId: null }); // the app starts again
    await useBrokerChoice.getState().hydrate();
    expect(useBrokerChoice.getState().brokerId).toBe("zerodha");
    useBrokerChoice.getState().forget();
    expect(useBrokerChoice.getState().brokerId).toBeNull();
    expect(mockStore["ipobell.broker.v1"]).toBeUndefined();
  });
  it("an unknown or removed broker is not kept", async () => {
    useBrokerChoice.getState().save("fake-broker");
    expect(useBrokerChoice.getState().brokerId).toBeNull();
    mockStore["ipobell.broker.v1"] = "gone-broker";
    await useBrokerChoice.getState().hydrate();
    expect(useBrokerChoice.getState().brokerId).toBeNull();
  });
  it("a pick made while the saved one is still being read is not overwritten", async () => {
    mockStore["ipobell.broker.v1"] = "groww";
    const reading = useBrokerChoice.getState().hydrate();
    useBrokerChoice.getState().save("dhan");
    await reading;
    expect(useBrokerChoice.getState().brokerId).toBe("dhan");
  });
  it("the choice stays on the phone: it is not written to the database", () => {
    const store = read("features/ipos/brokerChoice.ts");
    expect(store).not.toMatch(/supabase/);
  });
});

describe("on the screens", () => {
  it("every IPO row and the IPO page show the button only while bids can be placed", () => {
    const card = read("features/ipos/components/IpoCard.tsx");
    expect(card).toContain("const canInvest = canInvestNow(ipo, useNowMinute());");
    expect(card).toContain("{canInvest ? (");
    expect(card).toContain("onPress={invest}");
    const bar = read("features/ipos/components/detail/ActionBar.tsx");
    expect(bar).toContain("const canApply = canInvestNow(ipo, useNowMinute());");
    expect(bar).toContain('<Button title={label} icon="flash" variant="dark" onPress={invest} style={{ flex: 1, backgroundColor: INVEST_GREEN.to }}');
    expect(bar).toContain('accessibilityLabel={t("ipoDetail.bar.changeBroker")} onPress={chooseBroker}');
  });
  it("with a saved broker the tap opens it directly, and falls back to the list if it cannot be opened", () => {
    const hook = read("features/ipos/useInvestNow.ts");
    expect(hook).toContain("if (!saved) return chooseBroker();");
    expect(hook).toContain('openAndTrack(saved, slug).then((how) => (how === "failed" ? chooseBroker() : undefined), chooseBroker);');
  });
  it("the brokers page remembers the tapped broker, shows it first, and lets the person forget it", () => {
    const page = read("app/(tabs)/(home,watchlist,allotment,profile,business)/brokers.tsx");
    expect(page).toContain("save(b.id);");
    expect(page).toContain("orderBrokers(saved?.id).map");
    expect(page).toContain('title={t("shell.brokers.continueWith", { name: saved.name })}');
    expect(page).toContain('t("shell.brokers.forget")');
    expect(en["shell.brokers.continueWith"]).toBe("Continue with {name}");
    expect(en["shell.brokers.forget"]).toBe("Forget my broker");
    expect(read("app/(tabs)/(home,watchlist,allotment,profile,business)/legal/privacy.tsx")).toContain("The broker you pick is remembered on your phone only");
  });
});

describe("broker logos", () => {
  it("every broker in the list has its own logo file, and there are no stray ones", () => {
    const { existsSync, readdirSync, statSync } = jest.requireActual<typeof import("fs")>("fs");
    const dir = join(SRC, "..", "assets", "brokers");
    for (const b of BROKERS) {
      const file = join(dir, `${b.id}.png`);
      expect(existsSync(file)).toBe(true);
      expect(statSync(file).size).toBeGreaterThan(1000);
      expect(readFileSync(file).subarray(1, 4).toString("latin1")).toBe("PNG");
    }
    expect(readdirSync(dir).filter((f: string) => f.endsWith(".png")).sort()).toEqual(BROKERS.map((b) => `${b.id}.png`).sort());
    const map = read("features/ipos/brokerLogos.ts");
    for (const b of BROKERS) expect(map).toContain(`require("../../../assets/brokers/${b.id}.png")`);
  });
  it("the brokers page shows the logo on every tile and on the saved broker, with initials only as a fallback", () => {
    const page = read("app/(tabs)/(home,watchlist,allotment,profile,business)/brokers.tsx");
    expect(page.match(/source=\{brokerLogo\(/g)).toHaveLength(2);
    expect(page).toContain("monogram(b.name)");
  });
});
