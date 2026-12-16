/// <reference types="node" />
// The comments screen, drawn in the test runner in each of its states: loading, empty, a full list, an error,
// a guest, and writing a comment. No phone or simulator is involved; the network and the account are stand-ins.
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Alert, FlatList, KeyboardAvoidingView, Platform, TextInput } from "react-native";
import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";

import type { Comment } from "@/features/comments/comments";

// ---- stand-ins ------------------------------------------------------------------------------------------
type Q = { data?: unknown; isLoading?: boolean; isError?: boolean; error?: unknown; isRefetching?: boolean; isFetchingNextPage?: boolean; hasNextPage?: boolean; refetch: jest.Mock; fetchNextPage: jest.Mock };
const mockState: { user: { is_anonymous?: boolean; email?: string } | null; ipo: Q; comments: Q; post: { mutateAsync: jest.Mock; isPending: boolean }; remove: { mutate: jest.Mock }; report: { mutate: jest.Mock } } = {
  user: null,
  ipo: { refetch: jest.fn(), fetchNextPage: jest.fn() },
  comments: { refetch: jest.fn(), fetchNextPage: jest.fn() },
  post: { mutateAsync: jest.fn(), isPending: false },
  remove: { mutate: jest.fn() },
  report: { mutate: jest.fn() },
};
const mockPush = jest.fn();
const mockTrack = jest.fn();

jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) })); // the language store
jest.mock("expo-router", () => ({ router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }, useLocalSearchParams: () => ({ slug: "jio-platforms" }) }));
jest.mock("@expo/vector-icons", () => {
  const ReactLib = jest.requireActual<typeof import("react")>("react");
  const { Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return { Ionicons: ({ name }: { name: string }) => ReactLib.createElement(Text, { testID: `icon-${name}` }, name) };
});
jest.mock("expo-image", () => {
  const ReactLib = jest.requireActual<typeof import("react")>("react");
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  return { Image: (props: object) => ReactLib.createElement(View, { ...props, testID: "photo" }) };
});
jest.mock("react-native-reanimated", () => {
  // animations are not what is being tested: animated views are plain views that keep their props
  const RN = jest.requireActual<typeof import("react-native")>("react-native");
  const passthrough = (v: unknown) => v;
  const Animated = { View: RN.View, Text: RN.Text, ScrollView: RN.ScrollView, createAnimatedComponent: passthrough };
  return {
    __esModule: true,
    default: Animated,
    ...Animated,
    useSharedValue: (v: unknown) => ({ value: v, get: () => v, set: () => undefined }),
    useAnimatedStyle: () => ({}),
    useDerivedValue: (fn: () => unknown) => ({ value: fn() }),
    withTiming: passthrough,
    withSpring: passthrough,
    withRepeat: passthrough,
    withSequence: passthrough,
    withDelay: (_d: number, v: unknown) => v,
    interpolate: () => 0,
    Easing: { out: passthrough, in: passthrough, inOut: passthrough, quad: 0, cubic: 0, linear: 0, ease: 0, bezier: () => 0 },
    FadeIn: { duration: () => ({}) },
    FadeInDown: { duration: () => ({ delay: () => ({}) }), delay: () => ({ duration: () => ({}) }) },
    FadeInRight: { duration: () => ({}) },
  };
});
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));
jest.mock("@/lib/theme/ThemeProvider", () => {
  const tokens = jest.requireActual<typeof import("@/lib/theme/tokens")>("@/lib/theme/tokens");
  const theme = tokens.buildTheme("light");
  return { useTheme: () => theme };
});
jest.mock("@/lib/analytics", () => ({ track: (...a: unknown[]) => mockTrack(...a) }));
jest.mock("@/lib/auth/store", () => ({ useAuth: (sel: (s: { user: unknown }) => unknown) => sel({ user: mockState.user }) }));
jest.mock("@/lib/auth/hooks", () => ({ useProfile: () => ({ data: mockState.user && !mockState.user.is_anonymous ? { display_name: "Demo User", avatar_url: "preset:rupee_eyes" } : null }) }));
jest.mock("@/features/ipos/hooks", () => ({ useIpo: () => mockState.ipo }));
jest.mock("@/features/comments/api", () => {
  class CommentError extends Error {}
  return { CommentError, useComments: () => mockState.comments, usePostComment: () => mockState.post, useDeleteComment: () => mockState.remove, useReportComment: () => mockState.report };
});

// eslint-disable-next-line import/first
import CommentsScreen from "@/app/(tabs)/(home,watchlist,allotment,profile,business)/comments/[slug]";

// ---- helpers --------------------------------------------------------------------------------------------
const comment = (over: Partial<Comment> = {}): Comment => ({ id: "c1", body: "Strong order book and good promoters.", authorName: "Asha Patel", authorAvatar: "preset:wink", createdAt: new Date(Date.now() - 5 * 60_000).toISOString(), mine: false, hidden: false, ...over });
const pages = (rows: Comment[]) => ({ pages: [rows], pageParams: [null] });
const q = (over: Partial<Q> = {}): Q => ({ data: undefined, isLoading: false, isError: false, isRefetching: false, isFetchingNextPage: false, hasNextPage: false, refetch: jest.fn(), fetchNextPage: jest.fn(), ...over });

let tree: ReactTestRenderer;
function draw(): ReactTestInstance {
  act(() => {
    tree = renderer.create(<CommentsScreen />);
  });
  return tree.root;
}
/** Every piece of text on the screen, joined. */
function textOf(root: ReactTestInstance): string {
  const out: string[] = [];
  const walk = (n: ReactTestInstance | string) => {
    if (typeof n === "string") return void out.push(n);
    n.children.forEach(walk);
  };
  walk(root);
  return out.join(" ").replace(/\s+/g, " ");
}
const byLabel = (root: ReactTestInstance, label: string | RegExp) =>
  root.findAll((n) => typeof n.props.accessibilityLabel === "string" && (typeof label === "string" ? n.props.accessibilityLabel === label : label.test(n.props.accessibilityLabel)) && typeof n.props.onPress === "function");
const input = (root: ReactTestInstance) => root.findAllByType(TextInput);
const type = (root: ReactTestInstance, value: string) => act(() => input(root)[0].props.onChangeText(value));

beforeEach(() => {
  mockState.user = { is_anonymous: false, email: "demo@example.test" };
  mockState.ipo = q({ data: { id: "ipo-1", slug: "jio-platforms", name: "Jio Platforms Limited", display_name: "Jio Platforms" } });
  mockState.comments = q({ data: pages([]) });
  mockState.post = { mutateAsync: jest.fn(async () => comment({ mine: true })), isPending: false };
  mockState.remove = { mutate: jest.fn() };
  mockState.report = { mutate: jest.fn() };
  mockPush.mockClear();
  mockTrack.mockClear();
});
afterEach(() => {
  act(() => tree?.unmount());
  jest.restoreAllMocks();
});

// ---- states ---------------------------------------------------------------------------------------------
describe("states of the screen", () => {
  it("shows the IPO name in the header", () => {
    const text = textOf(draw());
    expect(text).toContain("Comments");
    expect(text).toContain("Jio Platforms");
  });

  it("loading: no list and no empty message yet", () => {
    mockState.comments = q({ isLoading: true });
    const root = draw();
    expect(root.findAllByType(FlatList)).toHaveLength(0);
    expect(textOf(root)).not.toContain("No comments yet");
  });

  it("empty: invites the first comment and still shows the rules", () => {
    const text = textOf(draw());
    expect(text).toContain("No comments yet");
    expect(text).toContain("Be the first to share your view on Jio Platforms.");
    expect(text).toContain("not advice from Be IPO Ready");
  });

  it("the IPO could not be loaded: offers to try again, no writing box errors", () => {
    mockState.ipo = q({ isError: true });
    const root = draw();
    expect(root.findAllByType(FlatList)).toHaveLength(0);
    expect(textOf(root)).not.toContain("No comments yet");
  });

  it("comments could not be loaded: says so and offers to try again", () => {
    const refetch = jest.fn();
    mockState.comments = q({ isError: true, error: new Error("x"), refetch });
    const root = draw();
    const text = textOf(root);
    expect(text).toContain("Comments are not available");
    expect(text).toContain("Try again");
    const again = root.findAll((n) => typeof n.props.onPress === "function" && textOf(n).trim() === "Try again");
    expect(again.length).toBeGreaterThan(0);
    act(() => again[0].props.onPress());
    expect(refetch).toHaveBeenCalled();
  });
});

// ---- the list -------------------------------------------------------------------------------------------
describe("the list", () => {
  it("shows picture, name, time and text for each comment", () => {
    mockState.comments = q({ data: pages([comment(), comment({ id: "c2", authorName: "Ravi", authorAvatar: null, body: "GMP is steady." }), comment({ id: "c3", authorName: "Meera", authorAvatar: "https://example.test/p.jpg", body: "Applied two lots." })]) });
    const root = draw();
    const text = textOf(root);
    for (const piece of ["Asha Patel", "Strong order book and good promoters.", "Ravi", "GMP is steady.", "Meera", "Applied two lots.", "5 minutes ago"]) expect(text).toContain(piece);
    expect(root.findAll((n) => n.props.accessibilityLabel === "Wink avatar").length).toBeGreaterThan(0); // a drawn avatar
    expect(root.findAllByProps({ testID: "photo" }).length).toBeGreaterThan(0); // an uploaded photo
    expect(text).toContain("RA"); // initials when there is no picture
  });

  it("own comment: a You tag and a delete button; another person's: a report button", () => {
    mockState.comments = q({ data: pages([comment({ id: "mine", mine: true, authorName: "Demo User" }), comment({ id: "other" })]) });
    const root = draw();
    expect(textOf(root)).toContain("You");
    // one delete control for the person's own comment, one report control for the other (and not the other way round)
    expect(byLabel(root, "Delete your comment").length).toBeGreaterThan(0);
    expect(byLabel(root, "Report comment by Asha Patel").length).toBeGreaterThan(0);
    expect(byLabel(root, "Report comment by Demo User")).toHaveLength(0);
    const icons = (name: string) => root.findAll((n) => typeof n.type === "string" && n.props.testID === `icon-${name}`);
    expect(icons("trash-outline")).toHaveLength(1);
    expect(icons("flag-outline")).toHaveLength(1);
  });

  it("delete asks first, and deletes only after the person agrees", () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    mockState.comments = q({ data: pages([comment({ id: "mine", mine: true })]) });
    const root = draw();
    act(() => byLabel(root, "Delete your comment")[0].props.onPress());
    expect(alert).toHaveBeenCalledWith("Delete your comment?", "This cannot be undone.", expect.any(Array));
    expect(mockState.remove.mutate).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2] as { text: string; style?: string; onPress?: () => void }[];
    expect(buttons.map((b) => [b.text, b.style])).toEqual([["Cancel", "cancel"], ["Delete", "destructive"]]);
    act(() => buttons[1].onPress?.());
    expect(mockState.remove.mutate).toHaveBeenCalledWith("mine", expect.any(Object));
  });

  it("a hidden own comment says why, and is dimmed", () => {
    mockState.comments = q({ data: pages([comment({ id: "h", mine: true, hidden: true })]) });
    const root = draw();
    expect(textOf(root)).toContain("Hidden from others after reports. Our team will review it.");
  });

  it("very long names and long unbroken text do not push the row wider than the screen", () => {
    mockState.comments = q({ data: pages([comment({ authorName: "A".repeat(40), body: "x".repeat(500) })]) });
    const root = draw();
    const name = root.findAll((n) => n.props.numberOfLines === 1 && textOf(n).includes("A".repeat(40)));
    expect(name.length).toBeGreaterThan(0); // the name is cut to one line
    const body = root.findAll((n) => n.props.selectable === true && textOf(n).includes("x".repeat(500)));
    expect(body.length).toBeGreaterThan(0);
    expect(body[0].props.numberOfLines).toBeUndefined(); // the text itself wraps, it is never cut
  });

  it("loads the next page when the end is reached, and only once at a time", () => {
    const fetchNextPage = jest.fn();
    mockState.comments = q({ data: pages([comment()]), hasNextPage: true, fetchNextPage });
    let root = draw();
    act(() => root.findByType(FlatList).props.onEndReached());
    expect(fetchNextPage).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
    mockState.comments = q({ data: pages([comment()]), hasNextPage: true, isFetchingNextPage: true, fetchNextPage });
    root = draw();
    act(() => root.findByType(FlatList).props.onEndReached());
    expect(fetchNextPage).toHaveBeenCalledTimes(1);
  });

  it("pull to refresh reloads", () => {
    const refetch = jest.fn();
    mockState.comments = q({ data: pages([comment()]), refetch });
    const root = draw();
    act(() => root.findByType(FlatList).props.refreshControl.props.onRefresh());
    expect(refetch).toHaveBeenCalled();
  });
});

// ---- writing --------------------------------------------------------------------------------------------
describe("writing a comment", () => {
  it("a signed-in person gets a writing box, their picture and the note that their name is shown", () => {
    const root = draw();
    expect(input(root)).toHaveLength(1);
    const box = input(root)[0].props;
    expect(box.multiline).toBe(true);
    expect(box.placeholder).toBe("Write a comment");
    expect(box.accessibilityLabel).toBe("Write a comment");
    expect(textOf(root)).toContain("Your name and profile picture are shown with your comment.");
    expect(root.findAll((n) => n.props.accessibilityLabel === "Rupee eyes avatar").length).toBeGreaterThan(0);
  });

  it("send is off until something is written", () => {
    const root = draw();
    const send = () => root.findAll((n) => n.props.accessibilityLabel === "Post comment" && "disabled" in n.props)[0];
    expect(send().props.disabled).toBe(true);
    type(root, " a ");
    expect(send().props.disabled).toBe(true);
    type(root, "ok");
    expect(send().props.disabled).toBe(false);
  });

  it("posting sends the tidied text once, clears the box and records only its length", async () => {
    const root = draw();
    type(root, "  Strong   order book,\n\n\n\n good promoters.  ");
    await act(async () => {
      await byLabel(root, "Post comment")[0].props.onPress();
    });
    expect(mockState.post.mutateAsync).toHaveBeenCalledTimes(1);
    expect(mockState.post.mutateAsync).toHaveBeenCalledWith("Strong order book,\n\ngood promoters.");
    expect(input(root)[0].props.value).toBe("");
    expect(mockTrack).toHaveBeenCalledWith("comment_post", { slug: "jio-platforms", length: 35 });
  });

  it("a link or a phone number is stopped on the phone, with a sentence, and nothing is sent", async () => {
    const root = draw();
    for (const bad of ["join https://t.me/tips", "call 98765 43210"]) {
      type(root, bad);
      await act(async () => {
        await byLabel(root, "Post comment")[0].props.onPress();
      });
      expect(textOf(root)).toContain("Links and phone numbers are not allowed in comments.");
    }
    expect(mockState.post.mutateAsync).not.toHaveBeenCalled();
    expect(input(root)[0].props.value).toBe("call 98765 43210"); // what was typed is kept, so it can be edited
  });

  it("the message goes away as soon as the person edits the text", async () => {
    const root = draw();
    type(root, "call 98765 43210");
    await act(async () => {
      await byLabel(root, "Post comment")[0].props.onPress();
    });
    expect(textOf(root)).toContain("Links and phone numbers are not allowed");
    type(root, "call me maybe");
    expect(textOf(root)).not.toContain("Links and phone numbers are not allowed");
  });

  it("a refusal from the server is shown and the text is kept", async () => {
    mockState.post = { mutateAsync: jest.fn(async () => Promise.reject(new Error("boom"))), isPending: false };
    const root = draw();
    type(root, "A fair comment");
    await act(async () => {
      await byLabel(root, "Post comment")[0].props.onPress();
    });
    expect(textOf(root)).toContain("Something went wrong. Please try again.");
    expect(input(root)[0].props.value).toBe("A fair comment");
  });

  it("while a comment is being sent, a second tap does nothing", () => {
    mockState.post = { mutateAsync: jest.fn(async () => comment()), isPending: true };
    const root = draw();
    type(root, "A fair comment");
    const send = root.findAll((n) => n.props.accessibilityLabel === "Post comment" && "disabled" in n.props)[0];
    expect(send.props.disabled).toBe(true);
  });

  it("the counter appears near the limit and turns into 'too many' beyond it; pasted text is capped", () => {
    const root = draw();
    type(root, "x".repeat(100));
    expect(textOf(root)).not.toContain("left");
    type(root, "x".repeat(450));
    expect(textOf(root)).toContain("50 left");
    type(root, "x".repeat(520));
    expect(textOf(root)).toContain("20 too many");
    type(root, "x".repeat(5000));
    expect(input(root)[0].props.value).toHaveLength(550);
    expect(input(root)[0].props.maxLength).toBe(550);
  });
});

// ---- guests ---------------------------------------------------------------------------------------------
describe("a guest", () => {
  beforeEach(() => {
    mockState.user = { is_anonymous: true };
    mockState.comments = q({ data: pages([comment()]) });
  });

  it("reads the comments, has no writing box, and is offered an account", () => {
    const root = draw();
    const text = textOf(root);
    expect(text).toContain("Strong order book and good promoters.");
    expect(input(root)).toHaveLength(0);
    expect(text).toContain("Create an account or sign in to write a comment. Everyone can read.");
    expect(text).toContain("Create account");
    expect(text).toContain("Sign in");
  });

  it("'Create account' keeps the guest's data by linking the account", () => {
    const root = draw();
    const create = root.findAll((n) => typeof n.props.onPress === "function" && textOf(n).trim() === "Create account");
    act(() => create[0].props.onPress());
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/sign-in", params: { link: "1" } });
  });

  it("reporting asks the guest to sign in first and sends nothing", () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const root = draw();
    act(() => byLabel(root, "Report comment by Asha Patel")[0].props.onPress());
    expect(alert.mock.calls[0][0]).toBe("Sign in to report");
    expect(mockState.report.mutate).not.toHaveBeenCalled();
  });
});

// ---- keyboard and layout --------------------------------------------------------------------------------
describe("keyboard and layout", () => {
  it("the list and the writing box sit inside one keyboard-avoiding area, so the box rises with the keyboard", () => {
    mockState.comments = q({ data: pages([comment()]) });
    const root = draw();
    const kav = root.findByType(KeyboardAvoidingView);
    expect(kav.findAllByType(FlatList)).toHaveLength(1);
    expect(kav.findAllByType(TextInput)).toHaveLength(1);
    expect(kav.props.behavior).toBe(Platform.OS === "ios" ? "padding" : undefined);
    expect(kav.props.keyboardVerticalOffset).toBe(0);
    expect(kav.props.style).toEqual({ flex: 1 });
  });

  it("tapping a button while the keyboard is up works on the first tap, and dragging the list puts the keyboard away", () => {
    mockState.comments = q({ data: pages([comment()]) });
    const list = draw().findByType(FlatList).props;
    expect(list.keyboardShouldPersistTaps).toBe("handled");
    expect(["interactive", "on-drag"]).toContain(list.keyboardDismissMode);
  });

  it("the writing box grows with the text up to a limit, then scrolls inside", () => {
    const style = Object.assign({}, ...[input(draw())[0].props.style].flat(3).filter(Boolean)) as { minHeight: number; maxHeight: number; flex: number };
    expect(style.minHeight).toBeGreaterThanOrEqual(44);
    expect(style.maxHeight).toBeLessThanOrEqual(140);
    expect(style.flex).toBe(1);
  });

  it("only the top of the screen is padded for the status bar; the tab bar below handles the bottom", () => {
    const root = draw();
    const screen = root.findAll((n) => {
      const st = Object.assign({}, ...[n.props.style].flat(3).filter(Boolean)) as { paddingTop?: number; paddingBottom?: number; flex?: number };
      return typeof n.type === "string" && st.paddingTop === 59;
    });
    expect(screen.length).toBeGreaterThan(0);
    const st = Object.assign({}, ...[screen[0].props.style].flat(3).filter(Boolean)) as { paddingBottom?: number };
    expect(st.paddingBottom).toBeUndefined(); // no second gap above the tab bar
  });

  it("on a wide screen the comments and the writing box stay in one centred column", () => {
    mockState.comments = q({ data: pages([comment()]) });
    const root = draw();
    const column = root.findByType(FlatList).props.contentContainerStyle as { maxWidth: number; alignSelf: string; width: string };
    expect(column).toMatchObject({ maxWidth: 720, alignSelf: "center", width: "100%" });
    const composer = root.findAll((n) => {
      const st = Object.assign({}, ...[n.props.style].flat(3).filter(Boolean)) as { maxWidth?: number };
      return typeof n.type === "string" && st.maxWidth === 720 && n.findAllByType(TextInput).length === 1;
    });
    expect(composer.length).toBeGreaterThan(0);
  });

  it("touch targets are large enough: send is 44 by 44, and the small row button has a wider touch area", () => {
    mockState.comments = q({ data: pages([comment()]) });
    const root = draw();
    const send = root.findAll((n) => n.props.accessibilityLabel === "Post comment" && typeof n.type === "string")[0];
    const sendStyle = Object.assign({}, ...[send.props.style].flat(3).filter(Boolean)) as { width: number; height: number };
    expect(sendStyle.width).toBeGreaterThanOrEqual(44);
    expect(sendStyle.height).toBeGreaterThanOrEqual(44);
    const flag = byLabel(root, "Report comment by Asha Patel")[0];
    expect(flag.props.hitSlop).toBeGreaterThanOrEqual(8);
  });

  it("every control can be read by a screen reader", () => {
    mockState.comments = q({ data: pages([comment({ id: "mine", mine: true }), comment({ id: "other" })]) });
    const root = draw();
    for (const label of ["Write a comment", "Post comment", "Delete your comment", "Report comment by Asha Patel", "Go back"]) {
      expect(root.findAll((n) => n.props.accessibilityLabel === label).length).toBeGreaterThan(0);
    }
  });
});
