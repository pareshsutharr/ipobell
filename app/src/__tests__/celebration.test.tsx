/// <reference types="node" />
// The party-popper burst for an allotment: who earns it, where the confetti flies, and what is drawn.
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";
import React from "react";
import { AccessibilityInfo, Text } from "react-native";
import renderer, { act, type ReactTestRenderer } from "react-test-renderer";

import { BURST_GAP_MS, BURSTS, burstPieces, celebrationMs, CONFETTI_COLORS, isWin, PIECES_PER_BURST, shouldCelebrate } from "@/features/applications/celebration";

const mockHaptic = jest.fn(async () => undefined);
jest.mock("expo-haptics", () => ({ notificationAsync: () => mockHaptic(), NotificationFeedbackType: { Success: "success" } }));

// eslint-disable-next-line import/first
import { Celebration } from "@/features/applications/components/Celebration";

const SRC = join(__dirname, "..");
const read = (...p: string[]) => readFileSync(join(SRC, ...p), "utf8");

describe("who earns a celebration", () => {
  it("allotted and partly allotted do; nothing else does", () => {
    expect(isWin("allotted")).toBe(true);
    expect(isWin("partial")).toBe(true);
    for (const s of ["not_allotted", "not_applied", "pending", "lookup_failed", "manual", "error", "not_found", "", null, undefined]) expect(isWin(s as string)).toBe(false);
  });

  it("one allotted person among several is enough; none is not", () => {
    expect(shouldCelebrate([{ status: "not_allotted" }, { status: "allotted" }, { status: "lookup_failed" }])).toBe(true);
    expect(shouldCelebrate([{ status: "partial" }])).toBe(true);
    expect(shouldCelebrate([{ status: "not_allotted" }, { status: "not_applied" }, { status: "pending" }])).toBe(false);
    expect(shouldCelebrate([])).toBe(false);
    expect(shouldCelebrate(null)).toBe(false);
  });
});

describe("where the confetti flies", () => {
  it("two bursts, from opposite bottom corners", () => {
    expect(BURSTS).toBe(2);
    const left = burstPieces(0, 390, 844);
    const right = burstPieces(1, 390, 844);
    expect(left).toHaveLength(PIECES_PER_BURST);
    expect(left.every((p) => p.fromX === 0 && p.fromY === 844)).toBe(true);
    expect(right.every((p) => p.fromX === 390 && p.fromY === 844)).toBe(true);
    expect(left.every((p) => p.endX > p.fromX)).toBe(true);
    expect(right.every((p) => p.endX < p.fromX)).toBe(true);
  });

  it("every piece rises, comes back down a little, and stays on the screen, on small and large phones and tablets", () => {
    for (const [w, h] of [[320, 568], [390, 844], [440, 956], [820, 1180], [956, 440]]) {
      for (let b = 0; b < 4; b++) {
        for (const p of burstPieces(b, w, h)) {
          expect(p.peakY).toBeLessThan(p.fromY); // goes up
          expect(p.endY).toBeGreaterThan(p.peakY); // then falls
          expect(p.endY).toBeLessThanOrEqual(h);
          expect(p.peakY).toBeGreaterThanOrEqual(0);
          expect(p.endX).toBeGreaterThanOrEqual(8);
          expect(p.endX).toBeLessThanOrEqual(w - 8);
          expect(p.size).toBeGreaterThanOrEqual(7);
          expect(p.size).toBeLessThanOrEqual(14);
          expect(CONFETTI_COLORS).toContain(p.color);
        }
      }
    }
  });

  it("the same burst is drawn the same way again, and different bursts differ", () => {
    expect(burstPieces(2, 390, 844)).toEqual(burstPieces(2, 390, 844));
    expect(burstPieces(2, 390, 844)).not.toEqual(burstPieces(4, 390, 844));
    expect(new Set(burstPieces(0, 390, 844).map((p) => p.color)).size).toBeGreaterThan(3);
  });

  it("it is over in about two seconds", () => {
    expect(celebrationMs()).toBeGreaterThan(BURST_GAP_MS);
    expect(celebrationMs()).toBeLessThan(2600);
  });
});

describe("what is drawn", () => {
  let tree: ReactTestRenderer;
  const flush = async () => {
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
  };
  beforeEach(() => {
    jest.useFakeTimers();
    mockHaptic.mockClear();
  });
  afterEach(() => {
    act(() => tree?.unmount());
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("nothing until it is fired", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    act(() => {
      tree = renderer.create(<Celebration trigger={0} />);
    });
    await flush();
    expect(tree.toJSON()).toBeNull();
    expect(mockHaptic).not.toHaveBeenCalled();
  });

  it("fired: two bursts of confetti, no words, never in the way of touches, and gone afterwards", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    act(() => {
      tree = renderer.create(<Celebration trigger={1} />);
    });
    await flush();
    const layer = tree.root.findAll((n) => typeof n.type === "string" && n.props.testID === "celebration");
    expect(layer).toHaveLength(1);
    expect(layer[0].props.pointerEvents).toBe("none");
    expect(layer[0].props.accessibilityElementsHidden).toBe(true);
    expect(layer[0].children).toHaveLength(BURSTS * PIECES_PER_BURST);
    expect(tree.root.findAllByType(Text)).toHaveLength(0); // no text at all
    // boom, boom: one tap in the hand per burst
    act(() => jest.advanceTimersByTime(1));
    expect(mockHaptic).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(BURST_GAP_MS));
    expect(mockHaptic).toHaveBeenCalledTimes(2);
    act(() => jest.advanceTimersByTime(celebrationMs()));
    expect(tree.toJSON()).toBeNull();
    expect(mockHaptic).toHaveBeenCalledTimes(2);
  });

  it("the same trigger again does not fire twice; a new one does", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    act(() => {
      tree = renderer.create(<Celebration trigger={1} />);
    });
    await flush();
    act(() => jest.advanceTimersByTime(celebrationMs() + 10));
    act(() => tree.update(<Celebration trigger={1} />));
    await flush();
    expect(tree.toJSON()).toBeNull();
    act(() => tree.update(<Celebration trigger={2} />));
    await flush();
    expect(tree.toJSON()).not.toBeNull();
  });

  it("is skipped when the phone is set to reduce motion", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    act(() => {
      tree = renderer.create(<Celebration trigger={1} />);
    });
    await flush();
    act(() => jest.advanceTimersByTime(BURST_GAP_MS * 2));
    expect(tree.toJSON()).toBeNull();
    expect(mockHaptic).not.toHaveBeenCalled();
  });
});

describe("where it is fired", () => {
  it("on the results screen and on the Allotment tab, only when a check comes back allotted", () => {
    const add = read("app", "(tabs)", "(home,watchlist,allotment,profile,business)", "applications", "add.tsx");
    expect(add).toContain("if (shouldCelebrate(result.results)) setParty((n) => n + 1);");
    expect(add).toContain("if (fresh && shouldCelebrate([fresh])) setParty((n) => n + 1);");
    expect(add).toContain("<Celebration trigger={party} />");
    const tab = read("app", "(tabs)", "(allotment)", "allotment.tsx");
    expect(tab).toContain("if (shouldCelebrate([r])) return setParty((n) => n + 1);");
    expect(tab).toContain("<Celebration trigger={party} />");
  });
});
