/// <reference types="node" />
// The news story page drawn in the test runner: an article with picture and summary, a headline without a
// summary, a video, a story that is gone, and the two buttons. No phone or simulator is involved.
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Share } from "react-native";
import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";

import type { NewsItem } from "@/features/news/news";

const mockState: { query: { data?: NewsItem | null; isLoading: boolean; error: unknown; refetch: jest.Mock } } = { query: { data: null, isLoading: false, error: null, refetch: jest.fn() } };
const mockOpen = jest.fn();
const mockBack = jest.fn();
const mockTrack = jest.fn();

jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) })); // the language store
jest.mock("expo-router", () => ({ router: { back: () => mockBack(), push: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));
jest.mock("@expo/vector-icons", () => {
  const ReactLib = jest.requireActual<typeof import("react")>("react");
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return { Ionicons: () => ReactLib.createElement(Text, null, "") };
});
jest.mock("expo-image", () => {
  const ReactLib = jest.requireActual<typeof import("react")>("react");
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  return { Image: (props: object) => ReactLib.createElement(View, { ...props, testID: "picture" }) };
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
jest.mock("@/lib/browser", () => ({ openInApp: (...a: unknown[]) => mockOpen(...a) }));
jest.mock("@/features/shell/components/PageHeader", () => {
  const ReactLib = jest.requireActual<typeof import("react")>("react");
  const { Text, View } = jest.requireActual<typeof import("react-native")>("react-native");
  return { PageHeader: ({ title, subtitle, right }: { title: string; subtitle?: string; right?: React.ReactNode }) => ReactLib.createElement(View, null, ReactLib.createElement(Text, null, `${title} ${subtitle ?? ""}`), right) };
});
jest.mock("@/features/news/api", () => {
  class NewsNotSetUp extends Error {}
  return { NewsNotSetUp, useNewsItem: () => mockState.query };
});

/* eslint-disable import/first */
import { NewsNotSetUp } from "@/features/news/api";
import { NewsStory } from "@/features/news/NewsStory";
/* eslint-enable import/first */

const story = (over: Partial<NewsItem> = {}): NewsItem => ({ id: "7", title: "Acme Tools IPO opens for subscription on Monday", source: "The Economic Times", url: "https://economictimes.example.test/acme-ipo", publishedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(), imageUrl: "https://img.example.test/a.jpg", kind: "article", summary: "Acme Tools will open its Rs 500 crore public issue on Monday. The price band is Rs 95 to 100.", ...over });

let tree: ReactTestRenderer;
function draw(): ReactTestInstance {
  act(() => {
    tree = renderer.create(<NewsStory id="7" />);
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

beforeEach(() => {
  jest.clearAllMocks();
  mockState.query = { data: story(), isLoading: false, error: null, refetch: jest.fn() };
});

describe("news story page", () => {
  it("shows the picture, headline, publisher, age and the publisher's summary inside the app", () => {
    const root = draw();
    const text = textOf(root);
    expect(root.findAll((n) => n.props.testID === "picture" && typeof n.type === "string")).toHaveLength(1);
    expect(text).toContain("Acme Tools IPO opens for subscription on Monday");
    expect(text).toContain("The Economic Times · 2 h ago");
    expect(text).toContain("The price band is Rs 95 to 100.");
    expect(text).toContain("This summary and picture are from The Economic Times.");
    expect(text).toContain("belongs to its publisher");
    expect(mockOpen).not.toHaveBeenCalled(); // nothing leaves our page until the person asks
  });

  it("opens the full story on the publisher's page, inside the app, only when asked", async () => {
    const root = draw();
    expect(textOf(root)).toContain("Read the full story on The Economic Times");
    await press(root, (n) => n.props.testID === "news-open");
    expect(mockOpen).toHaveBeenCalledWith("https://economictimes.example.test/acme-ipo", "news", expect.any(String));
  });

  it("a headline with no summary and no picture still has its page and its button", () => {
    mockState.query.data = story({ summary: null, imageUrl: null, source: "Reuters" });
    const root = draw();
    const text = textOf(root);
    expect(root.findAll((n) => n.props.testID === "picture")).toHaveLength(0);
    expect(text).toContain("Read the full story on Reuters");
    expect(text).not.toContain("This summary and picture are from");
  });

  it("a video shows its thumbnail and a watch button", async () => {
    mockState.query.data = story({ kind: "video", summary: null, source: "Example Channel", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" });
    const root = draw();
    expect(textOf(root)).toContain("Watch the video");
    expect(textOf(root)).toContain("The full video belongs to its publisher");
    await press(root, (n) => n.props.testID === "news-open");
    expect(mockOpen).toHaveBeenCalledWith("https://www.youtube.com/watch?v=dQw4w9WgXcQ", "news_video", expect.any(String));
  });

  it("shares the headline with its link", async () => {
    const share = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" } as never);
    const root = draw();
    await press(root, (n) => n.props.accessibilityLabel === "Share this story");
    expect(share).toHaveBeenCalledWith({ message: "Acme Tools IPO opens for subscription on Monday\nhttps://economictimes.example.test/acme-ipo" });
    expect(mockTrack).toHaveBeenCalledWith("news_share", { kind: "article" });
    share.mockRestore();
  });

  it("says so when the story is gone, the server is not ready, or the phone is offline", async () => {
    mockState.query = { data: null, isLoading: false, error: null, refetch: jest.fn() };
    let root = draw();
    expect(textOf(root)).toContain("This story is no longer here");
    await press(root, (n) => textOf(n).includes("Back to the news"));
    expect(mockBack).toHaveBeenCalled();
    mockState.query = { data: undefined, isLoading: false, error: new NewsNotSetUp(), refetch: jest.fn() };
    expect(textOf(draw())).toContain("News is being set up");
    mockState.query = { data: undefined, isLoading: false, error: new Error("Network request failed"), refetch: jest.fn() };
    root = draw();
    expect(textOf(root)).toContain("Couldn't load");
  });
});
