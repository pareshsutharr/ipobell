/// <reference types="node" />
// The three forum screens drawn in the test runner: the topic list, starting a topic, and one topic with its
// replies. No phone or simulator is involved; the network and the account are stand-ins.
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Alert, TextInput } from "react-native";
import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";

import type { ForumReply, ForumTopic } from "@/features/forum/forum";

type Inf<T> = { data?: { pages: T[][] }; isLoading: boolean; error: unknown; isRefetching: boolean; isFetchingNextPage: boolean; hasNextPage: boolean; refetch: jest.Mock; fetchNextPage: jest.Mock };
const inf = <T,>(rows: T[] | undefined, over: Partial<Inf<T>> = {}): Inf<T> => ({ data: rows ? { pages: [rows] } : undefined, isLoading: false, error: null, isRefetching: false, isFetchingNextPage: false, hasNextPage: false, refetch: jest.fn(), fetchNextPage: jest.fn(), ...over });

const mockState: {
  user: { is_anonymous?: boolean } | null;
  params: Record<string, string>;
  topics: Inf<ForumTopic>;
  topic: { data?: ForumTopic | null; isLoading: boolean; error: unknown; isRefetching: boolean; refetch: jest.Mock };
  replies: Inf<ForumReply>;
  addTopic: { mutateAsync: jest.Mock; isPending: boolean };
  addReply: { mutateAsync: jest.Mock; isPending: boolean };
  remove: { mutate: jest.Mock };
  report: { mutate: jest.Mock };
  category: unknown;
} = { user: null, params: {}, topics: inf<ForumTopic>([]), topic: { isLoading: false, error: null, isRefetching: false, refetch: jest.fn() }, replies: inf<ForumReply>([]), addTopic: { mutateAsync: jest.fn(), isPending: false }, addReply: { mutateAsync: jest.fn(), isPending: false }, remove: { mutate: jest.fn() }, report: { mutate: jest.fn() }, category: undefined };
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockTrack = jest.fn();

jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) })); // the language store
jest.mock("expo-router", () => ({ router: { push: (...a: unknown[]) => mockPush(...a), replace: (...a: unknown[]) => mockReplace(...a), back: () => mockBack(), canGoBack: () => true }, useLocalSearchParams: () => mockState.params }));
jest.mock("@expo/vector-icons", () => {
  const ReactLib = jest.requireActual<typeof import("react")>("react");
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return { Ionicons: () => ReactLib.createElement(Text, null, "") };
});
jest.mock("expo-image", () => {
  const ReactLib = jest.requireActual<typeof import("react")>("react");
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  return { Image: (props: object) => ReactLib.createElement(View, props) };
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
jest.mock("@/lib/auth/store", () => ({ useAuth: (sel: (s: { user: unknown }) => unknown) => sel({ user: mockState.user }) }));
jest.mock("@/features/shell/components/PageHeader", () => {
  const ReactLib = jest.requireActual<typeof import("react")>("react");
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return { PageHeader: ({ title }: { title: string }) => ReactLib.createElement(Text, null, title) };
});
jest.mock("@/features/profile/Avatar", () => ({ Avatar: () => null }));
jest.mock("@/features/forum/api", () => {
  const forum = jest.requireActual<typeof import("@/features/forum/forum")>("@/features/forum/forum");
  class ForumError extends Error {
    kind: string;
    constructor(kind: keyof typeof forum.FORUM_FAILURE_TEXT) {
      super(forum.FORUM_FAILURE_TEXT[kind]);
      this.kind = kind;
    }
  }
  return {
    ForumError,
    useForumTopics: (category: unknown) => {
      mockState.category = category;
      return mockState.topics;
    },
    useForumTopic: () => mockState.topic,
    useForumReplies: () => mockState.replies,
    useAddTopic: () => mockState.addTopic,
    useAddReply: () => mockState.addReply,
    useDeletePost: () => mockState.remove,
    useReportPost: () => mockState.report,
  };
});

/* eslint-disable import/first */
import ForumScreen from "@/app/(tabs)/(home,watchlist,allotment,profile,business)/forum/index";
import NewTopicScreen from "@/app/(tabs)/(home,watchlist,allotment,profile,business)/forum/new";
import TopicScreen from "@/app/(tabs)/(home,watchlist,allotment,profile,business)/forum/[id]";
import { ForumError } from "@/features/forum/api";
/* eslint-enable import/first */

const topic = (over: Partial<ForumTopic> = {}): ForumTopic => ({ id: "t1", category: "sme", title: "How is the SME lot size decided?", body: "Asking before I apply.", authorName: "Asha Patel", authorAvatar: null, createdAt: new Date(Date.now() - 3_600_000).toISOString(), lastActivityAt: new Date(Date.now() - 600_000).toISOString(), replies: 2, mine: false, hidden: false, ...over });
const reply = (over: Partial<ForumReply> = {}): ForumReply => ({ id: "r1", body: "It depends on the price band.", authorName: "Ravi", authorAvatar: null, createdAt: new Date(Date.now() - 300_000).toISOString(), mine: false, hidden: false, ...over });

let tree: ReactTestRenderer;
function draw(el: React.ReactElement): ReactTestInstance {
  act(() => {
    tree = renderer.create(el);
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
const pressable = (root: ReactTestInstance, match: (n: ReactTestInstance) => boolean) => root.findAll((n) => typeof n.props.onPress === "function" && match(n));
const press = (root: ReactTestInstance, match: (n: ReactTestInstance) => boolean) => {
  const hit = pressable(root, match)[0];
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
  mockState.user = { is_anonymous: false };
  mockState.params = {};
  mockState.topics = inf<ForumTopic>([]);
  mockState.topic = { data: topic(), isLoading: false, error: null, isRefetching: false, refetch: jest.fn() };
  mockState.replies = inf<ForumReply>([]);
  mockState.addTopic = { mutateAsync: jest.fn(async () => "new-id"), isPending: false };
  mockState.addReply = { mutateAsync: jest.fn(async () => reply({ mine: true })), isPending: false };
  mockState.remove = { mutate: jest.fn() };
  mockState.report = { mutate: jest.fn() };
});

describe("topic list", () => {
  it("shows an empty forum with the house rules and a way to start", () => {
    const root = draw(<ForumScreen />);
    expect(textOf(root)).toContain("No topics yet");
    expect(textOf(root)).toContain("personal views of app users");
    expect(pressable(root, byTestId("forum-new"))).not.toHaveLength(0);
  });

  it("lists topics and opens one", async () => {
    mockState.topics = inf([topic(), topic({ id: "t2", title: "When is the refund credited?", category: "allotment", replies: 0 })]);
    const root = draw(<ForumScreen />);
    const text = textOf(root);
    expect(text).toContain("How is the SME lot size decided?");
    expect(text).toContain("When is the refund credited?");
    expect(text).toContain("SME IPOs");
    await press(root, byLabel(/^How is the SME lot size decided\?/));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/forum/[id]", params: { id: "t1" } });
  });

  it("filters by category and carries it into a new topic", async () => {
    const root = draw(<ForumScreen />);
    expect(mockState.category).toBeNull();
    await press(root, (n) => n.props.accessibilityLabel === "Allotment" || n.props.label === "Allotment");
    expect(mockState.category).toBe("allotment");
    await press(root, byTestId("forum-new"));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/forum/new", params: { category: "allotment" } });
  });

  it("says so when the forum is not on the server yet, or the phone is offline", () => {
    mockState.topics = inf<ForumTopic>(undefined, { error: new ForumError("not_set_up") });
    expect(textOf(draw(<ForumScreen />))).toContain("The forum is being set up");
    mockState.topics = inf<ForumTopic>(undefined, { error: new ForumError("offline") });
    expect(textOf(draw(<ForumScreen />))).toContain("Couldn't reach the server.");
  });

  it("marks the writer's own hidden topic", () => {
    mockState.topics = inf([topic({ hidden: true, mine: true })]);
    expect(textOf(draw(<ForumScreen />))).toContain("Hidden after reports");
  });
});

describe("starting a topic", () => {
  it("asks a guest to sign in and shows no form", () => {
    mockState.user = { is_anonymous: true };
    const root = draw(<NewTopicScreen />);
    expect(textOf(root)).toContain("Create an account or sign in to start a topic or reply.");
    expect(root.findAll((n) => n.type === TextInput)).toHaveLength(0);
  });

  it("checks category, title and text before sending, one at a time", async () => {
    const root = draw(<NewTopicScreen />);
    await press(root, byTestId("forum-post"));
    expect(textOf(root)).toContain("Choose a category for your topic.");
    await press(root, (n) => n.props.accessibilityRole === "radio" && textOf(n).includes("Allotment"));
    await press(root, byTestId("forum-post"));
    expect(textOf(root)).toContain("Write a title of at least 8 characters.");
    type(root, "forum-title", "When is the refund credited?");
    await press(root, byTestId("forum-post"));
    expect(textOf(root)).toContain("Write something first.");
    type(root, "forum-body", "Call me on 98765 43210");
    await press(root, byTestId("forum-post"));
    expect(textOf(root)).toContain("Links and phone numbers are not allowed.");
    expect(mockState.addTopic.mutateAsync).not.toHaveBeenCalled();
  });

  it("posts a tidy topic and opens it", async () => {
    mockState.params = { category: "sme" };
    const root = draw(<NewTopicScreen />);
    type(root, "forum-title", "  How is the   lot size decided? ");
    type(root, "forum-body", "Asking   before I apply.  ");
    await press(root, byTestId("forum-post"));
    expect(mockState.addTopic.mutateAsync).toHaveBeenCalledWith({ category: "sme", title: "How is the lot size decided?", body: "Asking before I apply." });
    expect(mockReplace).toHaveBeenCalledWith({ pathname: "/forum/[id]", params: { id: "new-id" } });
    expect(mockTrack).toHaveBeenCalledWith("forum_topic_post", { category: "sme" });
  });

  it("shows the server's refusal and keeps what was typed", async () => {
    mockState.params = { category: "sme" };
    mockState.addTopic.mutateAsync = jest.fn(async () => {
      throw new ForumError("rate");
    });
    const root = draw(<NewTopicScreen />);
    type(root, "forum-title", "How is the lot size decided?");
    type(root, "forum-body", "Asking before I apply.");
    await press(root, byTestId("forum-post"));
    expect(textOf(root)).toContain("You are posting quickly.");
    expect(root.findAll((n) => n.type === TextInput && n.props.testID === "forum-title")[0].props.value).toBe("How is the lot size decided?");
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe("one topic", () => {
  beforeEach(() => {
    mockState.params = { id: "t1" };
  });

  it("shows the topic, its replies in order and the house rules", () => {
    mockState.replies = inf([reply(), reply({ id: "r2", body: "Check the RHP for the exact lot.", authorName: "Meera" })]);
    const text = textOf(draw(<TopicScreen />));
    expect(text).toContain("How is the SME lot size decided?");
    expect(text).toContain("2 replies");
    expect(text.indexOf("It depends on the price band.")).toBeLessThan(text.indexOf("Check the RHP for the exact lot."));
    expect(text).toContain("personal views of app users");
  });

  it("says when a topic is gone", () => {
    mockState.topic = { data: null, isLoading: false, error: null, isRefetching: false, refetch: jest.fn() };
    const root = draw(<TopicScreen />);
    expect(textOf(root)).toContain("This topic is no longer there");
    expect(root.findAll((n) => n.type === TextInput)).toHaveLength(0);
  });

  it("sends a tidy reply and clears the box", async () => {
    const root = draw(<TopicScreen />);
    type(root, "forum-reply", "  Thanks,   that helps. ");
    await press(root, byTestId("forum-send"));
    expect(mockState.addReply.mutateAsync).toHaveBeenCalledWith("Thanks, that helps.");
    expect(root.findAll((n) => n.type === TextInput)[0].props.value).toBe("");
  });

  it("refuses a link before anything is sent, and shows a server refusal", async () => {
    const root = draw(<TopicScreen />);
    type(root, "forum-reply", "see www.example.com");
    await press(root, byTestId("forum-send"));
    expect(textOf(root)).toContain("Links and phone numbers are not allowed.");
    expect(mockState.addReply.mutateAsync).not.toHaveBeenCalled();
    mockState.addReply.mutateAsync = jest.fn(async () => {
      throw new ForumError("duplicate");
    });
    const again = draw(<TopicScreen />);
    type(again, "forum-reply", "Same again");
    await press(again, byTestId("forum-send"));
    expect(textOf(again)).toContain("You already posted this.");
  });

  it("a guest can read but is asked to sign in to reply or report", async () => {
    mockState.user = { is_anonymous: true };
    mockState.replies = inf([reply()]);
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const root = draw(<TopicScreen />);
    expect(textOf(root)).toContain("It depends on the price band.");
    expect(root.findAll((n) => n.type === TextInput)).toHaveLength(0);
    await press(root, byLabel("Report this reply"));
    expect(alert).toHaveBeenCalledWith("Sign in to report", expect.any(String));
    expect(mockState.report.mutate).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it("offers delete on the writer's own posts and report on everyone else's", async () => {
    mockState.topic.data = topic({ mine: true });
    mockState.replies = inf([reply({ id: "mine", mine: true }), reply({ id: "theirs" })]);
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const root = draw(<TopicScreen />);
    expect(pressable(root, byLabel("Delete your topic"))).not.toHaveLength(0);
    expect(pressable(root, byLabel("Report this topic"))).toHaveLength(0);
    // one reply is the writer's and one is not: each gets exactly one of the two actions
    const hosts = (label: string) => root.findAll((n) => typeof n.type === "string" && n.props.accessibilityLabel === label);
    expect(hosts("Delete your reply")).toHaveLength(1);
    expect(hosts("Report this reply")).toHaveLength(1);

    await press(root, byLabel("Delete your reply"));
    expect(mockState.remove.mutate).not.toHaveBeenCalled(); // asks first
    const del = (alert.mock.calls[0][2] as { text: string; onPress?: () => void }[]).find((b) => b.text === "Delete");
    act(() => del?.onPress?.());
    expect(mockState.remove.mutate).toHaveBeenCalledWith({ kind: "reply", id: "mine" }, expect.any(Object));

    await press(root, byLabel("Report this reply"));
    const reasons = alert.mock.calls[1][2] as { text: string; onPress?: () => void }[];
    expect(reasons.map((b) => b.text)).toContain("Paid tips or a group invite");
    act(() => reasons.find((b) => b.text === "Paid tips or a group invite")?.onPress?.());
    expect(mockState.report.mutate).toHaveBeenCalledWith({ kind: "reply", id: "theirs", reason: "tips" }, expect.any(Object));
    alert.mockRestore();
  });

  it("gives no reply box on a topic hidden after reports", () => {
    mockState.topic.data = topic({ mine: true, hidden: true });
    const root = draw(<TopicScreen />);
    expect(textOf(root)).toContain("Hidden after reports. Only you can see it.");
    expect(root.findAll((n) => n.type === TextInput)).toHaveLength(0);
  });
});
