/// <reference types="node" />
// The party confetti inside an allotted person's result box: who gets it, how the pieces fall, what is drawn.
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";
import React from "react";
import { AccessibilityInfo, Text } from "react-native";
import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";

import { CONFETTI_COLORS, isWin, RAIN_PIECES, rainPieces, seedOf, shouldCelebrate } from "@/features/applications/celebration";
import type { FamilyResult } from "@/features/applications/family";

jest.mock("@expo/vector-icons", () => {
  const ReactLib = jest.requireActual<typeof import("react")>("react");
  const RN = jest.requireActual<typeof import("react-native")>("react-native");
  return { Ionicons: ({ name }: { name: string }) => ReactLib.createElement(RN.Text, null, name) };
});
jest.mock("react-native-reanimated", () => {
  const RN = jest.requireActual<typeof import("react-native")>("react-native");
  const same = (v: unknown) => v;
  const Animated = { View: RN.View, Text: RN.Text, createAnimatedComponent: same };
  return { __esModule: true, default: Animated, ...Animated, useSharedValue: (v: unknown) => ({ value: v, get: () => v, set: () => undefined }), useAnimatedStyle: () => ({}), withTiming: same, withRepeat: same, Easing: { out: same, quad: 0, inOut: same, ease: 0 } };
});
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) }));
jest.mock("@/lib/theme/ThemeProvider", () => {
  const tokens = jest.requireActual<typeof import("@/lib/theme/tokens")>("@/lib/theme/tokens");
  const theme = tokens.buildTheme("light");
  return { useTheme: () => theme };
});

// eslint-disable-next-line import/first
import { ConfettiRain } from "@/features/applications/components/ConfettiRain";
// eslint-disable-next-line import/first
import { FamilyResultCard } from "@/features/applications/components/FamilyResultCard";

const SRC = join(__dirname, "..");
const read = (...p: string[]) => readFileSync(join(SRC, ...p), "utf8");
const result = (over: Partial<FamilyResult> = {}): FamilyResult => ({ panId: "p1", applicationId: "a1", label: "Father", relation: "father", panLast4: "000B", status: "allotted", sharesAllotted: 12, sharesApplied: 12, message: "12 shares allotted", lastCheckedAt: null, canRetry: false, retryAfterSeconds: null, manualUrl: null, ...over });
const rain = (root: ReactTestInstance) => root.findAll((n) => typeof n.type === "string" && n.props.testID === "confetti-rain");

let tree: ReactTestRenderer;
afterEach(() => {
  act(() => tree?.unmount());
  jest.restoreAllMocks();
});
const settle = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

describe("who gets confetti", () => {
  it("allotted and partly allotted do; nothing else does", () => {
    expect(isWin("allotted")).toBe(true);
    expect(isWin("partial")).toBe(true);
    for (const s of ["not_allotted", "not_applied", "pending", "lookup_failed", "manual", "error", "not_found", "", null, undefined]) expect(isWin(s as string)).toBe(false);
    expect(shouldCelebrate([{ status: "not_allotted" }, { status: "allotted" }])).toBe(true);
    expect(shouldCelebrate([{ status: "not_allotted" }, { status: "pending" }])).toBe(false);
    expect(shouldCelebrate(null)).toBe(false);
  });
});

describe("how the pieces fall", () => {
  it("small pieces, spread across the whole width of the box, each in its own lane", () => {
    const pieces = rainPieces(seedOf("p1"));
    expect(pieces).toHaveLength(RAIN_PIECES);
    const xs = pieces.map((p) => p.x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs); // left to right, one lane each
    expect(Math.min(...xs)).toBeLessThan(0.1);
    expect(Math.max(...xs)).toBeGreaterThan(0.9);
    for (const p of pieces) {
      expect(p.x).toBeGreaterThanOrEqual(0.03);
      expect(p.x).toBeLessThanOrEqual(0.97);
      expect(p.size).toBeGreaterThanOrEqual(4); // small
      expect(p.size).toBeLessThanOrEqual(7);
      expect(Math.abs(p.drift)).toBeLessThanOrEqual(0.06);
      expect(CONFETTI_COLORS).toContain(p.color);
    }
  });

  it("each piece has its own speed and start, so they do not fall as one sheet", () => {
    const pieces = rainPieces(seedOf("p1"));
    for (const p of pieces) {
      expect(p.durationMs).toBeGreaterThanOrEqual(2600);
      expect(p.durationMs).toBeLessThanOrEqual(4800);
      expect(p.delayMs).toBeGreaterThanOrEqual(0);
      expect(p.delayMs).toBeLessThanOrEqual(p.durationMs);
    }
    expect(new Set(pieces.map((p) => p.durationMs)).size).toBeGreaterThan(10);
    expect(new Set(pieces.map((p) => p.color)).size).toBeGreaterThan(3);
  });

  it("the same person always gets the same pattern; different people get different ones", () => {
    expect(rainPieces(seedOf("p1"))).toEqual(rainPieces(seedOf("p1")));
    expect(rainPieces(seedOf("p1"))).not.toEqual(rainPieces(seedOf("p2")));
    expect(seedOf("")).toBeGreaterThanOrEqual(0);
  });
});

describe("what is drawn", () => {
  it("the confetti stays inside its box, behind the text, and is never in the way of touches", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    act(() => {
      tree = renderer.create(<ConfettiRain seed="p1" />);
    });
    await settle();
    const layer = rain(tree.root)[0];
    expect(layer.props.pointerEvents).toBe("none");
    expect(layer.props.accessibilityElementsHidden).toBe(true);
    expect(Object.assign({}, ...[layer.props.style].flat(3).filter(Boolean))).toMatchObject({ position: "absolute", overflow: "hidden", top: 0, bottom: 0, left: 0, right: 0 });
    expect(layer.children).toHaveLength(0); // nothing until the size of the box is known
    act(() => layer.props.onLayout({ nativeEvent: { layout: { width: 358, height: 150 } } }));
    expect(rain(tree.root)[0].children).toHaveLength(RAIN_PIECES);
    expect(tree.root.findAllByType(Text)).toHaveLength(0); // no words
  });

  it("is not shown when the phone is set to reduce motion", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    act(() => {
      tree = renderer.create(<ConfettiRain seed="p1" />);
    });
    await settle();
    act(() => rain(tree.root)[0].props.onLayout({ nativeEvent: { layout: { width: 358, height: 150 } } }));
    expect(rain(tree.root)[0].children).toHaveLength(0);
  });

  it("only the box of an allotted person has confetti", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    for (const [status, expected] of [["allotted", 1], ["partial", 1], ["not_allotted", 0], ["not_applied", 0], ["pending", 0], ["lookup_failed", 0], ["manual", 0]] as const) {
      act(() => {
        tree = renderer.create(<FamilyResultCard result={result({ status })} ipoName="Jio Platforms" registrarName="KFin" />);
      });
      await settle();
      expect([status, rain(tree.root).length]).toEqual([status, expected]);
      act(() => tree.unmount());
    }
  });

  it("the allotted box still shows the person, the status and the shares, on top of the confetti", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    act(() => {
      tree = renderer.create(<FamilyResultCard result={result()} ipoName="Jio Platforms" registrarName="KFin" />);
    });
    await settle();
    const words: string[] = [];
    const walk = (n: ReactTestInstance | string) => (typeof n === "string" ? void words.push(n) : n.children.forEach(walk));
    walk(tree.root);
    const text = words.join(" ");
    for (const piece of ["Father", "Allotted", "12 shares", "Jio Platforms"]) expect(text).toContain(piece);
    // the confetti layer is the first thing in the box, so everything else is drawn over it
    const card = rain(tree.root)[0].parent as ReactTestInstance;
    expect((card.children[0] as ReactTestInstance).props.testID ?? (card.children[0] as ReactTestInstance).findAll((n) => n.props.testID === "confetti-rain").length).toBeTruthy();
  });
});

describe("where it is used", () => {
  it("there is no full-screen effect any more: the confetti lives in the result box only", () => {
    const add = read("app", "(tabs)", "(home,watchlist,allotment,profile,business)", "applications", "add.tsx");
    const tab = read("app", "(tabs)", "(allotment)", "allotment.tsx");
    for (const src of [add, tab]) expect(src).not.toContain("<Celebration");
    expect(read("features", "applications", "components", "FamilyResultCard.tsx")).toContain("{isWin(result.status) ? <ConfettiRain seed={result.panId} /> : null}");
  });

  it("the pieces fall from above the top edge to below the bottom edge, and repeat", () => {
    const src = read("features", "applications", "components", "ConfettiRain.tsx");
    expect(src).toContain("Animated.loop(");
    expect(src).toContain("outputRange: [-tall - 2, height + 2]");
    expect(src).toContain("useNativeDriver: true");
  });
});
