/// <reference types="node" />
// "My news": the rules for the chosen topics, and the screen drawn in the test runner (choosing topics, the
// alert switch with and without permission, a failed save). No phone or simulator is involved.
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import * as fs from "fs";
import * as path from "path";
import React from "react";
import { Switch } from "react-native";
import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";

const mockState: { saved: { topics: string[]; notify: boolean } | undefined; save: jest.Mock<(p: unknown) => Promise<unknown>>; permission: boolean } = { saved: undefined, save: jest.fn(), permission: true };
const mockRegister = jest.fn(async (_userId: string) => "token");
const mockTrack = jest.fn();

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) })); // the language store
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));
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
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));
jest.mock("@/lib/theme/ThemeProvider", () => {
  const tokens = jest.requireActual<typeof import("@/lib/theme/tokens")>("@/lib/theme/tokens");
  const theme = tokens.buildTheme("light");
  return { useTheme: () => theme };
});
jest.mock("@/lib/analytics", () => ({ track: (...a: unknown[]) => mockTrack(...a) }));
jest.mock("@/lib/auth/hooks", () => ({ useUserId: () => "u1" }));
jest.mock("@/lib/notifications/push", () => ({ requestPushPermission: jest.fn(async () => mockState.permission), registerDeviceForPush: (userId: string) => mockRegister(userId) }));
jest.mock("@/features/shell/components/PageHeader", () => {
  const ReactLib = jest.requireActual<typeof import("react")>("react");
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return { PageHeader: ({ title }: { title: string }) => ReactLib.createElement(Text, null, title) };
});
jest.mock("@/features/news/prefs", () => {
  const real = jest.requireActual<typeof import("@/features/news/prefs")>("@/features/news/prefs");
  return { ...real, useNewsPrefs: () => ({ data: mockState.saved }), useSaveNewsPrefs: () => ({ mutateAsync: mockState.save, isPending: false }) };
});

/* eslint-disable import/first */
import MyNewsScreen from "@/app/(tabs)/(news)/my-news";
import { classifyPrefsError, cleanTopics, followingText, parsePrefs, PrefsError, toggleTopic } from "@/features/news/prefs";
import { isTopic, NEWS_CHIPS } from "@/features/news/topics";
/* eslint-enable import/first */

describe("the chosen topics", () => {
  it("keeps only topics the app offers, once each, in the order of the chips", () => {
    expect(cleanTopics(["it", "pharma", "crypto", "it", 5, null, "ipo"])).toEqual(["ipo", "pharma", "it"]);
    expect(cleanTopics("pharma")).toEqual([]);
    expect(cleanTopics(["mine"])).toEqual([]); // "My news" is a view, not something that can be followed
  });

  it("reads what the server saved, and alerts need at least one topic", () => {
    expect(parsePrefs({ topics: ["pharma"], notify: true })).toEqual({ topics: ["pharma"], notify: true });
    expect(parsePrefs({ topics: [], notify: true })).toEqual({ topics: [], notify: false });
    expect(parsePrefs({ topics: ["nope"], notify: true })).toEqual({ topics: [], notify: false });
    expect(parsePrefs(null)).toEqual({ topics: [], notify: false });
  });

  it("ticks and unticks a topic", () => {
    expect(toggleTopic(["pharma"], "it")).toEqual(["pharma", "it"]);
    expect(toggleTopic(["pharma", "it"], "pharma")).toEqual(["it"]);
    expect(toggleTopic([], "nope")).toEqual([]);
  });

  it("describes what is followed in a few words", () => {
    expect(followingText([])).toBe("Nothing chosen yet");
    expect(followingText(["pharma", "it"])).toBe("Pharma, IT");
    expect(followingText(["ipo", "videos", "sme", "pharma", "it"])).toBe("All, Videos, SME and 2 more");
  });

  it("offers the same topics the database accepts", () => {
    const sql = fs.readFileSync(path.join(__dirname, "..", "..", "..", "supabase", "migrations", "20261119000700_news_preferences.sql"), "utf8");
    const allowed = /topics <@ array\[([^\]]+)\]::text\[\]/.exec(sql)?.[1].replace(/'/g, "").split(",").map((s) => s.trim()).sort();
    expect(NEWS_CHIPS.map((t) => t.key).sort()).toEqual(allowed);
    expect(isTopic("mine")).toBe(true);
  });

  it("puts save failures in plain words", () => {
    expect(classifyPrefsError({ code: "PGRST205", message: "Could not find the table 'public.news_preferences' in the schema cache" })).toBe("not_set_up");
    expect(classifyPrefsError({ message: "Network request failed" })).toBe("offline");
    expect(classifyPrefsError({ code: "23514" })).toBe("failed");
  });
});

describe("My news screen", () => {
  let tree: ReactTestRenderer;
  const draw = (): ReactTestInstance => {
    act(() => {
      tree = renderer.create(<MyNewsScreen />);
    });
    return tree.root;
  };
  const textOf = (root: ReactTestInstance): string => {
    const out: string[] = [];
    const walk = (n: ReactTestInstance | string) => (typeof n === "string" ? void out.push(n) : n.children.forEach(walk));
    walk(root);
    return out.join(" ").replace(/\s+/g, " ");
  };
  const press = (root: ReactTestInstance, testID: string) =>
    act(async () => {
      await root.findAll((n) => n.props.testID === testID && typeof n.props.onPress === "function")[0].props.onPress();
    });
  const flip = (root: ReactTestInstance, on: boolean) =>
    act(async () => {
      await root.findByType(Switch).props.onValueChange(on);
    });
  const checked = (root: ReactTestInstance) => root.findAll((n) => typeof n.type === "string" && n.props.accessibilityRole === "checkbox" && n.props.accessibilityState?.checked).map((n) => n.props.accessibilityLabel);

  beforeEach(() => {
    jest.clearAllMocks();
    mockState.saved = { topics: [], notify: false };
    mockState.permission = true;
    mockState.save = jest.fn(async (p: unknown) => p);
  });

  it("lists every topic, unticked at first, with the alert switch off", () => {
    const root = draw();
    expect(root.findAll((n) => typeof n.type === "string" && n.props.accessibilityRole === "checkbox")).toHaveLength(NEWS_CHIPS.length);
    expect(checked(root)).toEqual([]);
    expect(root.findByType(Switch).props.value).toBe(false);
    expect(textOf(root)).toContain("At most one alert every 3 hours, and none between 10 pm and 8 am.");
  });

  it("shows what is already saved", () => {
    mockState.saved = { topics: ["pharma", "it"], notify: true };
    const root = draw();
    expect(checked(root)).toEqual(["Pharma / Healthcare", "IT / Software Services"]);
    expect(root.findByType(Switch).props.value).toBe(true);
  });

  it("saves a tick at once", async () => {
    const root = draw();
    await press(root, "news-topic-pharma");
    expect(mockState.save).toHaveBeenCalledWith({ topics: ["pharma"], notify: false });
    expect(checked(root)).toEqual(["Pharma / Healthcare"]);
  });

  it("will not switch alerts on with no topic chosen", async () => {
    const root = draw();
    await flip(root, true);
    expect(textOf(root)).toContain("Choose at least one topic first.");
    expect(mockState.save).not.toHaveBeenCalled();
  });

  it("asks the phone for permission, registers the device and saves when alerts are switched on", async () => {
    mockState.saved = { topics: ["pharma"], notify: false };
    const root = draw();
    await flip(root, true);
    expect(mockRegister).toHaveBeenCalledWith("u1");
    expect(mockState.save).toHaveBeenCalledWith({ topics: ["pharma"], notify: true });
    expect(mockTrack).toHaveBeenCalledWith("news_alerts_on", { topics: 1 });
    expect(root.findByType(Switch).props.value).toBe(true);
  });

  it("leaves alerts off and explains when the phone refuses permission", async () => {
    mockState.saved = { topics: ["pharma"], notify: false };
    mockState.permission = false;
    const root = draw();
    await flip(root, true);
    expect(textOf(root)).toContain("Notifications are blocked for this app.");
    expect(mockState.save).not.toHaveBeenCalled();
    expect(root.findByType(Switch).props.value).toBe(false);
  });

  it("unticking the last topic switches alerts off with it", async () => {
    mockState.saved = { topics: ["pharma"], notify: true };
    const root = draw();
    await press(root, "news-topic-pharma");
    expect(mockState.save).toHaveBeenCalledWith({ topics: [], notify: false });
  });

  it("when saving fails, says so and goes back to what is really saved", async () => {
    mockState.save = jest.fn(async () => {
      throw new PrefsError("offline");
    });
    const root = draw();
    await press(root, "news-topic-pharma");
    expect(textOf(root)).toContain("No internet connection. Your choice was not saved.");
    expect(checked(root)).toEqual([]);
  });

  it("clears everything in one tap", async () => {
    mockState.saved = { topics: ["pharma", "it"], notify: true };
    const root = draw();
    await press(root, "news-clear");
    expect(mockState.save).toHaveBeenCalledWith({ topics: [], notify: false });
  });
});

describe("in the News tab", () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
  it("has a My news filter and a button to choose topics, on the tab only", () => {
    const view = read("features", "news", "NewsView.tsx");
    expect(view).toContain('{asTab ? <FilterChip label={t("news.my.title")}');
    expect(view).toContain('router.push("/my-news")');
    expect(read("app", "(tabs)", "(news)", "_layout.tsx")).toContain('<Stack.Screen name="my-news" />');
  });
  it("saves by changing the row or creating it, never with an upsert the database refuses", () => {
    const prefs = read("features", "news", "prefs.ts");
    expect(prefs).not.toContain(".upsert(");
    expect(prefs).toContain('.update({ topics: clean.topics, notify: clean.notify }).eq("user_id", userId).select("user_id")');
    expect(prefs).toContain('.insert({ user_id: userId, topics: clean.topics, notify: clean.notify })');
    // the database lets a user write only these columns
    const sql = fs.readFileSync(path.join(__dirname, "..", "..", "..", "supabase", "migrations", "20261119000700_news_preferences.sql"), "utf8");
    expect(sql).toContain("grant update (topics, notify) on public.news_preferences to authenticated");
    expect(sql).toContain("grant insert (user_id, topics, notify) on public.news_preferences to authenticated");
  });

  it("reads several topics in one request for My news, and nothing when none is chosen", () => {
    const api = read("features", "news", "api.ts");
    expect(api).toContain('if (topic === "mine" && mine.length === 0) return [];');
    expect(api).toContain('base.in("topic", mine)');
  });
});
