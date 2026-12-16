/// <reference types="node" />
// The financial tracker screen, drawn in the test runner in each of its states: signed out, loading, a load
// failure, nothing entered, quarters entered, and adding, editing and deleting a quarter. No phone or
// simulator is involved; the network and the account are stand-ins.
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Alert, TextInput } from "react-native";
import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";

import type { QuarterEntry } from "@/features/business/tracker";

type Query = { data?: QuarterEntry[]; isLoading: boolean; error: unknown; refetch: jest.Mock };
const mockState: { userId: string | null; query: Query; save: { mutateAsync: jest.Mock; isPending: boolean }; remove: { mutate: jest.Mock } } = {
  userId: "u1",
  query: { data: [], isLoading: false, error: null, refetch: jest.fn() },
  save: { mutateAsync: jest.fn(), isPending: false },
  remove: { mutate: jest.fn() },
};
const mockPush = jest.fn();
const mockTrackTool = jest.fn();
const mockLead = jest.fn();

jest.mock("expo-router", () => ({ router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));
jest.mock("@expo/vector-icons", () => {
  const ReactLib = jest.requireActual<typeof import("react")>("react");
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return { Ionicons: ({ name }: { name: string }) => ReactLib.createElement(Text, { testID: `icon-${name}` }, "") };
});
jest.mock("react-native-reanimated", () => {
  const RN = jest.requireActual<typeof import("react-native")>("react-native");
  const passthrough = (v: unknown) => v;
  const Animated = { View: RN.View, Text: RN.Text, ScrollView: RN.ScrollView, createAnimatedComponent: passthrough };
  return { __esModule: true, default: Animated, ...Animated, useSharedValue: (v: unknown) => ({ value: v }), useAnimatedStyle: () => ({}), withTiming: passthrough, withSpring: passthrough, withRepeat: passthrough, withSequence: passthrough, interpolate: () => 0, Easing: { out: passthrough, in: passthrough, inOut: passthrough, quad: 0, cubic: 0, linear: 0, ease: 0 } };
});
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) })); // the language store
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));
jest.mock("@/lib/theme/ThemeProvider", () => {
  const tokens = jest.requireActual<typeof import("@/lib/theme/tokens")>("@/lib/theme/tokens");
  const theme = tokens.buildTheme("light");
  return { useTheme: () => theme };
});
jest.mock("@/lib/analytics", () => ({ trackTool: (...a: unknown[]) => mockTrackTool(...a), track: jest.fn(), openExternal: jest.fn() }));
jest.mock("@/lib/auth/hooks", () => ({ useUserId: () => mockState.userId }));
jest.mock("@/lib/format", () => ({ ...jest.requireActual<typeof import("@/lib/format")>("@/lib/format"), todayIST: () => "2026-11-19" }));
jest.mock("@/features/shell/components/PageHeader", () => {
  const ReactLib = jest.requireActual<typeof import("react")>("react");
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return { PageHeader: ({ title }: { title: string }) => ReactLib.createElement(Text, null, title) };
});
jest.mock("@/features/business/components/LeadForm", () => {
  const ReactLib = jest.requireActual<typeof import("react")>("react");
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return { LeadForm: (props: { message?: string }) => { mockLead(props); return ReactLib.createElement(Text, null, "LEAD FORM"); } };
});
jest.mock("@/features/business/trackerApi", () => {
  class TrackerError extends Error {
    reason: string;
    constructor(reason: string) {
      super(reason);
      this.reason = reason;
    }
  }
  return {
    TrackerError,
    TRACKER_FAILURE_TEXT: { not_set_up: "The tracker is being set up on our side. Please try again later.", signed_out: "Please sign in again to save your figures.", offline: "No internet connection. Your figures were not saved; try again when you are online.", failed: "Could not save your figures. Please try again." },
    useQuarters: () => mockState.query,
    useSaveQuarter: () => mockState.save,
    useDeleteQuarter: () => mockState.remove,
  };
});

// eslint-disable-next-line import/first
import TrackerScreen from "@/app/(tabs)/(home,watchlist,allotment,profile,business)/business/tracker";
// eslint-disable-next-line import/first
import { TrackerError } from "@/features/business/trackerApi";

const q = (fy: number, quarter: 1 | 2 | 3 | 4, revenue: number, pat: number, extra: Partial<QuarterEntry> = {}): QuarterEntry => ({ fy, quarter, revenue, pat, ebitda: null, netWorth: null, debt: null, ...extra });
const YEAR = [q(2026, 3, 8, 0.8), q(2026, 4, 9, 0.9), q(2027, 1, 10, 1), q(2027, 2, 13, 1.3, { netWorth: 20, debt: 5 })];

let tree: ReactTestRenderer;
function draw(): ReactTestInstance {
  act(() => {
    tree = renderer.create(<TrackerScreen />);
  });
  return tree.root;
}
function textOf(root: ReactTestInstance): string {
  const out: string[] = [];
  const walk = (n: ReactTestInstance | string) => {
    if (typeof n === "string") return void out.push(n);
    n.children.forEach(walk);
  };
  walk(root);
  return out.join(" ").replace(/\s+/g, " ");
}
const press = (root: ReactTestInstance, match: (n: ReactTestInstance) => boolean) => {
  const hit = root.findAll((n) => typeof n.props.onPress === "function" && match(n))[0];
  if (!hit) throw new Error("nothing to press");
  return act(async () => {
    await hit.props.onPress();
  });
};
const byTestId = (id: string) => (n: ReactTestInstance) => n.props.testID === id;
const byLabel = (label: string | RegExp) => (n: ReactTestInstance) => typeof n.props.accessibilityLabel === "string" && (typeof label === "string" ? n.props.accessibilityLabel === label : label.test(n.props.accessibilityLabel));
const type = (root: ReactTestInstance, testID: string, value: string) => act(() => root.findAll((n) => n.type === TextInput && n.props.testID === testID)[0].props.onChangeText(value));

beforeEach(() => {
  jest.clearAllMocks();
  mockState.userId = "u1";
  mockState.query = { data: [], isLoading: false, error: null, refetch: jest.fn() };
  mockState.save = { mutateAsync: jest.fn(async (e: unknown) => e), isPending: false };
  mockState.remove = { mutate: jest.fn() };
});

describe("financial tracker screen", () => {
  it("asks a signed-out visitor to sign in and shows no form", () => {
    mockState.userId = null;
    const root = draw();
    expect(textOf(root)).toContain("Sign in to keep your quarterly figures on your account.");
    expect(root.findAll(byTestId("tracker-add"))).toHaveLength(0);
  });

  it("says so when the server is not ready or the phone is offline, with a retry", () => {
    mockState.query = { data: undefined, isLoading: false, error: new TrackerError("not_set_up"), refetch: jest.fn() };
    let root = draw();
    expect(textOf(root)).toContain("The tracker is being set up on our side.");
    mockState.query = { data: undefined, isLoading: false, error: new TrackerError("offline"), refetch: jest.fn() };
    root = draw();
    expect(textOf(root)).toContain("No internet connection.");
    return press(root, (n) => n.props.accessibilityRole === "button" || n.props.title === "Retry").then(() => undefined);
  });

  it("with nothing entered, shows the quarter that is due and no trend", () => {
    const text = textOf(draw());
    expect(text).toContain("Due now");
    expect(text).toContain("Q2 FY 2026-27");
    expect(text).toContain("Jul to Sep 2026 has ended.");
    expect(text).not.toContain("Latest quarter");
    expect(text).not.toContain("LEAD FORM");
    expect(mockTrackTool).toHaveBeenCalledWith("tracker", "start");
  });

  it("adds the due quarter: validates, saves and closes the form", async () => {
    const root = draw();
    await press(root, byTestId("tracker-add-due"));
    expect(textOf(root)).toContain("Add a quarter");
    await press(root, byTestId("tracker-save"));
    expect(textOf(root)).toContain("Enter the revenue for the quarter.");
    expect(mockState.save.mutateAsync).not.toHaveBeenCalled();

    type(root, "tracker-revenue", "12.5");
    await press(root, byTestId("tracker-save"));
    expect(textOf(root)).toContain("Enter the profit after tax for the quarter.");

    type(root, "tracker-pat", "-1.2");
    await press(root, byTestId("tracker-save"));
    expect(mockState.save.mutateAsync).toHaveBeenCalledWith(q(2027, 2, 12.5, -1.2));
    expect(mockTrackTool).toHaveBeenCalledWith("tracker", "complete", { quarters: 1 });
    expect(textOf(root)).not.toContain("Add a quarter");
  });

  it("keeps the form open and explains when saving fails", async () => {
    mockState.save.mutateAsync = jest.fn(async () => {
      throw new TrackerError("offline");
    });
    const root = draw();
    await press(root, byTestId("tracker-add-due"));
    type(root, "tracker-revenue", "10");
    type(root, "tracker-pat", "1");
    await press(root, byTestId("tracker-save"));
    expect(textOf(root)).toContain("Your figures were not saved");
    expect(textOf(root)).toContain("Add a quarter");
  });

  it("refuses a profit larger than revenue", async () => {
    const root = draw();
    await press(root, byTestId("tracker-add-due"));
    type(root, "tracker-revenue", "5");
    type(root, "tracker-pat", "50");
    await press(root, byTestId("tracker-save"));
    expect(textOf(root)).toContain("Profit is larger than revenue.");
    expect(mockState.save.mutateAsync).not.toHaveBeenCalled();
  });

  it("with a year of quarters, shows the trend, the last twelve months and the lead form", () => {
    mockState.query.data = YEAR;
    const text = textOf(draw());
    expect(text).not.toContain("Due now");
    expect(text).toContain("Latest quarter");
    expect(text).toContain("+30.0%"); // 10 → 13 against the previous quarter
    expect(text).toContain("₹40 Cr"); // last twelve months of revenue
    expect(text).toContain("0.25x");
    expect(text).toContain("All quarters entered");
    expect(text).toContain("LEAD FORM");
    expect(mockLead).toHaveBeenCalledWith(expect.objectContaining({ source: "business-hub", tool: "tracker", message: expect.stringContaining("last 12 months revenue ₹40 Cr") }));
  });

  it("with a gap, lists the missing quarter and explains what twelve months needs", () => {
    mockState.query.data = [YEAR[0], YEAR[2], YEAR[3]];
    const root = draw();
    const text = textOf(root);
    expect(text).toContain("Missing quarters");
    expect(text).toContain("Enter four quarters in a row");
    expect(root.findAll(byLabel("Add Q4 FY 2025-26")).length).toBeGreaterThan(0);
  });

  it("opens an entered quarter with its figures filled in, and saves the change", async () => {
    mockState.query.data = YEAR;
    const root = draw();
    await press(root, byLabel("Edit Q1 FY 2026-27"));
    expect(textOf(root)).toContain("Edit quarter");
    expect(root.findAll((n) => n.type === TextInput && n.props.testID === "tracker-revenue")[0].props.value).toBe("10");
    type(root, "tracker-revenue", "11");
    await press(root, byTestId("tracker-save"));
    expect(mockState.save.mutateAsync).toHaveBeenCalledWith(q(2027, 1, 11, 1));
    expect(mockTrackTool).toHaveBeenCalledWith("tracker", "complete", { quarters: 4 });
  });

  it("asks before deleting a quarter", async () => {
    mockState.query.data = YEAR;
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const root = draw();
    await press(root, byLabel("Delete Q2 FY 2026-27"));
    expect(mockState.remove.mutate).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith("Delete Q2 FY 2026-27?", expect.any(String), expect.any(Array));
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    act(() => buttons.find((b) => b.text === "Delete")?.onPress?.());
    expect(mockState.remove.mutate).toHaveBeenCalledWith(YEAR[3], expect.any(Object));
    alert.mockRestore();
  });
});
