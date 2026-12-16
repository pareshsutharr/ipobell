/// <reference types="node" />
// The sector board on the "IPOs by sector" screen: block layout, what each block shows, colours, and tapping.
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";
import React from "react";
import renderer, { act, type ReactTestRenderer } from "react-test-renderer";

import { blockDetail, boardHeight, HEAT_LEGEND, heatColor, heatLevel, sectorIcon, sectorShortName, treemap } from "@/features/ipos/sectorMap";
import type { SectorStat } from "@/features/ipos/sectors";
import { en } from "@/lib/i18n/en";

jest.mock("@/lib/theme/ThemeProvider", () => {
  const tokens = jest.requireActual<typeof import("@/lib/theme/tokens")>("@/lib/theme/tokens");
  const theme = tokens.buildTheme("light");
  return { useTheme: () => theme, useSignedColor: () => () => "#000" };
});
jest.mock("@expo/vector-icons", () => {
  const R = jest.requireActual<typeof import("react")>("react");
  const Ionicons = (p: { name: string }) => R.createElement("Ionicons", p);
  return { Ionicons: Object.assign(Ionicons, { glyphMap: new Proxy({}, { has: () => true, get: () => 1 }) }) };
});
jest.mock("react-native-reanimated", () => {
  const R = jest.requireActual<typeof import("react")>("react");
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  const shared = (v: unknown) => ({ value: v, get: () => v, set: () => undefined });
  const A = { View, createAnimatedComponent: (c: unknown) => c };
  return { __esModule: true, default: A, ...A, useSharedValue: shared, useAnimatedStyle: () => ({}), withSpring: (v: unknown) => v, withTiming: (v: unknown) => v, Easing: { out: (x: unknown) => x, cubic: 0 }, createElement: R.createElement };
});

// the component reads the chosen language (lib/i18n), which keeps it on the phone
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) }));

// eslint-disable-next-line import/first
import { SectorBoard } from "@/features/ipos/components/SectorBoard";

const ROOT = join(__dirname, "..", "..", "..");
// the figures on live on 17 Nov 2026
const LIVE: [string, number, number | null][] = [["Agro / Food Processing", 20, 14.16], ["Chemicals / Specialty", 22, 21.6], ["Financial Services / NBFC", 37, 14.12], ["FMCG / Consumer Goods", 15, 21.32], ["Infrastructure / EPC", 48, 11.44], ["IT / Software Services", 32, 24.17], ["Manufacturing / Engineering", 143, 19.5], ["Other", 72, 9.3], ["Pharma / Healthcare", 41, 15.9], ["Renewable Energy", 16, 11.32], ["Retail / E-commerce", 29, 13.04], ["Textile / Apparel", 25, 6.82]];
const stat = ([sector, total, gain]: [string, number, number | null]): SectorStat => ({ sector, total, open: 0, upcoming: 0, closed: 0, listed: total, avgListingGain: gain, listedAboveIssue: 0, listedWithPrice: total, avgSubscription: null, totalRaisedCr: null });

describe("block layout", () => {
  it("fills the board exactly: areas follow the number of IPOs, nothing overlaps, nothing sticks out", () => {
    for (const W of [296, 328, 358, 408, 560]) {
      const H = boardHeight(W);
      const blocks = treemap(LIVE, (r) => r[1], W, H);
      expect(blocks).toHaveLength(12);
      const total = LIVE.reduce((s, r) => s + r[1], 0);
      for (const b of blocks) {
        expect(b.x).toBeGreaterThanOrEqual(-0.01);
        expect(b.y).toBeGreaterThanOrEqual(-0.01);
        expect(b.x + b.w).toBeLessThanOrEqual(W + 0.01);
        expect(b.y + b.h).toBeLessThanOrEqual(H + 0.01);
        expect(b.w * b.h).toBeCloseTo((b.item[1] / total) * W * H, 3);
      }
      for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) {
        const a = blocks[i], b = blocks[j];
        const overlapW = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), overlapH = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        expect(overlapW > 0.01 && overlapH > 0.01).toBe(false);
      }
    }
  });

  it("the biggest sector comes first, in the top-left corner, and no block is a thin sliver", () => {
    const blocks = treemap(LIVE, (r) => r[1], 358, boardHeight(358));
    expect(blocks[0].item[0]).toBe("Manufacturing / Engineering");
    expect(blocks[0].x).toBe(0);
    expect(blocks[0].y).toBe(0);
    for (const b of blocks) expect(Math.max(b.w / b.h, b.h / b.w)).toBeLessThan(2.6);
  });

  it("with today's figures every block carries its name on small and normal phones", () => {
    for (const W of [296, 328, 358, 408]) {
      for (const b of treemap(LIVE, (r) => r[1], W, boardHeight(W))) expect(["full", "compact", "stack", "mini", "name"]).toContain(blockDetail(b.w - 3, b.h - 3));
    }
  });

  it("sectors with no IPOs are left out, and an empty or zero-sized board gives nothing", () => {
    expect(treemap([["A", 5], ["B", 0], ["C", NaN]] as [string, number][], (r) => r[1], 300, 300).map((b) => b.item[0])).toEqual(["A"]);
    expect(treemap([], () => 1, 300, 300)).toEqual([]);
    expect(treemap(LIVE, (r) => r[1], 0, 300)).toEqual([]);
    const one = treemap([["A", 7]] as [string, number][], (r) => r[1], 300, 200);
    expect(one[0]).toMatchObject({ x: 0, y: 0 });
    expect(one[0].w * one[0].h).toBeCloseTo(60000, 3);
  });

  it("what a block shows depends on its size", () => {
    expect(blockDetail(235, 172)).toBe("full");
    expect(blockDetail(89, 61)).toBe("compact");
    expect(blockDetail(71, 96)).toBe("stack");
    expect(blockDetail(59, 56)).toBe("mini");
    expect(blockDetail(73, 50)).toBe("name");
    expect(blockDetail(35, 35)).toBe("icon");
    expect(blockDetail(20, 60)).toBe("none");
  });
});

describe("names, pictures and colours", () => {
  it("each of the admin panel's twelve sectors has its own short name and picture", () => {
    const admin = readFileSync(join(ROOT, "admin", "src", "lib", "ipo-admin-data.ts"), "utf8");
    const sectors = [...(/export const SECTORS = \[([\s\S]*?)\] as const;/.exec(admin)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect(sectors).toHaveLength(12);
    expect(new Set(sectors.map(sectorShortName)).size).toBe(12);
    expect(new Set(sectors.map(sectorIcon)).size).toBe(12);
    for (const s of sectors) {
      expect(sectorShortName(s).length).toBeLessThanOrEqual(14);
      expect(sectorIcon(s)).not.toBe("pie-chart-outline");
    }
    expect(sectorShortName("Defence / Aerospace")).toBe("Defence"); // a sector added later still gets a name and a picture
    expect(sectorIcon("Defence / Aerospace")).toBe("pie-chart-outline");
  });

  it("a higher average listing gain is a deeper green; a loss is red; no listing yet is grey", () => {
    expect([-25, -3, 0, 4.9, 5, 12, 19.99, 20, 80].map(heatLevel)).toEqual([-2, -1, 0, 0, 1, 2, 3, 4, 4]);
    expect(heatLevel(null)).toBeNull();
    expect(heatLevel(NaN)).toBeNull();
    for (const dark of [false, true]) {
      const fills = [-2, -1, 0, 1, 2, 3, 4].map((l) => heatColor(l as -2, dark).fill);
      expect(new Set([...fills, heatColor(null, dark).fill]).size).toBe(8);
      for (const l of [-2, -1, 0, 1, 2, 3, 4, null]) expect(heatColor(l as -2, dark).ink).toMatch(/^#[0-9A-F]{6}$/i);
    }
    expect(HEAT_LEGEND.map((l) => l.level)).toEqual([-1, 0, 1, 2, 3, 4]);
  });
});

describe("drawn on screen", () => {
  let tree: ReactTestRenderer;
  afterEach(() => {
    act(() => tree?.unmount());
  });

  it("every sector is a button that says its figures, and tapping one reports that sector", () => {
    const onPress = jest.fn();
    act(() => {
      tree = renderer.create(<SectorBoard width={358} sectors={LIVE.map(stat)} onPress={onPress} />);
    });
    const buttons = tree.root.findAll((n) => n.props.accessibilityRole === "button" && typeof n.props.onPress === "function" && typeof n.type !== "string");
    const labels = [...new Set(buttons.map((b) => b.props.accessibilityLabel as string))];
    expect(labels).toHaveLength(12);
    expect(labels).toContain("Manufacturing / Engineering, 143 IPOs, +19.5% average listing gain");
    expect(labels).toContain("Textile / Apparel, 25 IPOs, +6.8% average listing gain");
    act(() => buttons.find((b) => (b.props.accessibilityLabel as string).startsWith("IT / Software Services"))!.props.onPress());
    expect(onPress).toHaveBeenCalledWith("IT / Software Services");
    const text = JSON.stringify(tree.toJSON());
    for (const name of ["Manufacturing", "Pharma", "Finance", "Renewables", "FMCG"]) expect(text).toContain(name);
  });

  it("a sector where nothing has listed says so, and the group without a sector is not on the board", () => {
    act(() => {
      tree = renderer.create(<SectorBoard width={358} sectors={[stat(["Renewable Energy", 4, null]), { ...stat(["x", 9, 1]), sector: null }]} onPress={() => undefined} />);
    });
    const labels = [...new Set(tree.root.findAll((n) => n.props.accessibilityRole === "button" && typeof n.type !== "string").map((b) => b.props.accessibilityLabel as string))];
    expect(labels).toEqual(["Renewable Energy, 4 IPOs, No listing yet"]);
  });

  it("the sector screen shows the board above the list, with a legend and a plain explanation", () => {
    const screen = readFileSync(join(ROOT, "app", "src", "app", "(tabs)", "(home,watchlist,allotment,profile,business)", "sectors", "index.tsx"), "utf8");
    expect(screen).toContain("<SectorBoard width={boardWidth} sectors={sectors} onPress={(s) => open(s)} />");
    expect(screen).toContain("HEAT_LEGEND.map");
    expect(screen).toContain('{t("ipoList.sectors.boardHelp")}');
    expect(screen).toContain('{t("ipoList.sectors.note")}');
    expect(en["ipoList.sectors.boardHelp"]).toMatch(/^Bigger block = more IPOs\. Greener = higher average gain on listing day\./);
    expect(en["ipoList.sectors.note"]).toBe("Past listings in a sector say nothing certain about the next one.");
  });
});
