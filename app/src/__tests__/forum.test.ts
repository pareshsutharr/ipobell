/// <reference types="node" />
import { describe, expect, it } from "@jest/globals";
import * as fs from "fs";
import * as path from "path";

import {
  categoryLabel, classifyForumError, cleanTitle, FORUM_CATEGORIES, FORUM_FAILURE_TEXT, isCategory, leftText, parseReplies, parseReply, parseTopic, parseTopics,
  postProblem, repliesText, REPLY_MAX, TITLE_MAX, TITLE_MIN, titleProblem, TOPIC_BODY_MAX,
} from "@/features/forum/forum";

const topicRow = { id: "t1", category: "sme", title: "How is the SME lot size decided?", body: "Asking before I apply.", author_name: "Asha Patel", author_avatar: "preset:wink", created_at: "2026-11-19T05:00:00Z", last_activity_at: "2026-11-19T06:00:00Z", replies: 3, mine: true, hidden: false };
const replyRow = { id: "r1", body: "It depends on the price band.", author_name: "Ravi", author_avatar: null, created_at: "2026-11-19T05:10:00Z", mine: false, hidden: false };

describe("what is read from the server", () => {
  it("reads a topic", () => {
    expect(parseTopic(topicRow)).toEqual({ id: "t1", category: "sme", title: "How is the SME lot size decided?", body: "Asking before I apply.", authorName: "Asha Patel", authorAvatar: "preset:wink", createdAt: "2026-11-19T05:00:00Z", lastActivityAt: "2026-11-19T06:00:00Z", replies: 3, mine: true, hidden: false });
  });

  it("fills gaps safely and never shows an unknown category or a bad count", () => {
    const t = parseTopic({ ...topicRow, category: "crypto", author_name: null, last_activity_at: "soon", replies: -4, mine: "yes", hidden: 1 });
    expect(t).toMatchObject({ category: "general", authorName: "App user", lastActivityAt: "2026-11-19T05:00:00Z", replies: 0, mine: false, hidden: false });
    expect(parseTopic({ ...topicRow, replies: 2.9 })?.replies).toBe(2);
  });

  it("drops a row it cannot show", () => {
    for (const bad of [null, "x", { ...topicRow, id: "" }, { ...topicRow, title: null }, { ...topicRow, body: "" }, { ...topicRow, created_at: "soon" }, { ...topicRow, title: "x".repeat(TITLE_MAX + 11) }, { ...topicRow, body: "x".repeat(TOPIC_BODY_MAX + 21) }]) expect(parseTopic(bad)).toBeNull();
    for (const bad of [null, { ...replyRow, id: 5 }, { ...replyRow, body: "x".repeat(REPLY_MAX + 21) }, { ...replyRow, created_at: null }]) expect(parseReply(bad)).toBeNull();
  });

  it("reads lists once per id and ignores junk", () => {
    expect(parseTopics([topicRow, topicRow, null, { id: "t2" }]).map((t) => t.id)).toEqual(["t1"]);
    expect(parseReplies([replyRow, { ...replyRow, id: "r2" }, replyRow]).map((r) => r.id)).toEqual(["r1", "r2"]);
    expect(parseTopics("x")).toEqual([]);
    expect(parseReplies(null)).toEqual([]);
  });
});

describe("what may be typed", () => {
  it("checks a title", () => {
    expect(titleProblem("  How   is the lot size decided? ")).toBeNull();
    expect(cleanTitle("  How   is\nthe lot size decided? ")).toBe("How is the lot size decided?");
    expect(titleProblem("Short")).toBe(`Write a title of at least ${TITLE_MIN} characters.`);
    expect(titleProblem("x".repeat(TITLE_MAX + 1))).toBe(`Keep the title within ${TITLE_MAX} characters.`);
    expect(titleProblem("Join my group at t.me/tips today")).toBe("Links and phone numbers are not allowed.");
    expect(titleProblem("Call 98765 43210 for sure allotment")).toBe("Links and phone numbers are not allowed.");
  });

  it("checks a post, with a longer limit for a topic than for a reply", () => {
    expect(postProblem("Looks fine to me.", REPLY_MAX)).toBeNull();
    expect(postProblem(" ", REPLY_MAX)).toBe("Write something first.");
    expect(postProblem("x".repeat(REPLY_MAX + 1), REPLY_MAX)).toBe(`Keep it within ${REPLY_MAX} characters.`);
    expect(postProblem("x".repeat(REPLY_MAX + 1), TOPIC_BODY_MAX)).toBeNull();
    expect(postProblem("see www.example.com", REPLY_MAX)).toBe("Links and phone numbers are not allowed.");
    expect(postProblem("The issue price is 1,25,000 per lot and opens on 21 Nov 2026.", REPLY_MAX)).toBeNull(); // prices and dates are not phone numbers
  });

  it("warns only when the limit is near", () => {
    expect(leftText("hello", REPLY_MAX)).toBeNull();
    expect(leftText("x".repeat(REPLY_MAX - 10), REPLY_MAX)).toBe("10 left");
    expect(leftText("x".repeat(REPLY_MAX + 3), REPLY_MAX)).toBe("3 too many");
  });
});

describe("categories and wording", () => {
  it("has the same categories as the database", () => {
    const sql = fs.readFileSync(path.join(__dirname, "..", "..", "..", "supabase", "migrations", "20261119000300_forum.sql"), "utf8");
    const inDb = /category\s+text not null check \(category in \(([^)]+)\)\)/.exec(sql)?.[1].replace(/'/g, "").split(",").map((s) => s.trim());
    expect(inDb).toEqual(FORUM_CATEGORIES.map((c) => c.key));
    expect(sql).toContain("char_length(title) between 8 and 120");
    expect(sql).toContain("char_length(body) between 2 and 1500");
    expect(sql).toContain("char_length(body) between 2 and 800");
  });

  it("names a category and recognises one", () => {
    expect(categoryLabel("basics")).toBe("New to IPOs");
    expect(categoryLabel("nope")).toBe("General");
    expect(isCategory("business")).toBe(true);
    expect(isCategory("nope")).toBe(false);
    expect(isCategory(null)).toBe(false);
  });

  it("counts replies in words", () => {
    expect([repliesText(0), repliesText(1), repliesText(12)]).toEqual(["No replies yet", "1 reply", "12 replies"]);
  });

  it("puts every server refusal in plain words", () => {
    const cases: [string, keyof typeof FORUM_FAILURE_TEXT][] = [["TITLE_TOO_SHORT", "title"], ["TITLE_TOO_LONG", "title"], ["INVALID_CATEGORY", "category"], ["TOPIC_NOT_FOUND", "not_found"], ["SIGN_IN_REQUIRED", "sign_in"], ["COMMENT_HAS_LINK", "has_link"], ["COMMENT_RATE_LIMIT", "rate"], ["REPORT_RATE_LIMIT", "rate"], ["COMMENT_DUPLICATE", "duplicate"], ["OWN_COMMENT", "own"], ["COMMENT_NOT_FOUND", "not_found"], ["COMMENT_TOO_LONG", "too_long"], ["COMMENT_EMPTY", "empty"]];
    for (const [message, kind] of cases) expect(classifyForumError({ message })).toBe(kind);
    expect(classifyForumError({ code: "PGRST202", message: "Could not find the function public.list_forum_topics" })).toBe("not_set_up");
    expect(classifyForumError({ message: "Network request failed" })).toBe("offline");
    expect(classifyForumError(null)).toBe("failed");
    for (const text of Object.values(FORUM_FAILURE_TEXT)) expect(text.length).toBeGreaterThan(10);
  });

  it("every refusal the database can raise is one the app knows", () => {
    const sql = fs.readFileSync(path.join(__dirname, "..", "..", "..", "supabase", "migrations", "20261119000300_forum.sql"), "utf8");
    const raised = new Set([...sql.matchAll(/raise exception '([A-Z_]+)'/g)].map((m) => m[1]));
    for (const code of raised) {
      if (["INVALID_REASON", "INVALID_KIND", "NOT_AUTHENTICATED"].includes(code)) continue; // cannot be reached from the app's own screens
      expect(classifyForumError({ message: code })).not.toBe("failed");
    }
  });
});

describe("the screens", () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", "app", "(tabs)", ...p), "utf8");
  const dir = "(home,watchlist,allotment,profile,business)";

  it("are reachable from the IPO list", () => {
    expect(read("(home)", "index.tsx")).toContain('router.push("/forum")');
    for (const f of ["index.tsx", "new.tsx", "[id].tsx"]) expect(fs.existsSync(path.join(__dirname, "..", "app", "(tabs)", dir, "forum", f))).toBe(true);
  });

  it("say that posts are users' own views and ask guests to sign in before writing", () => {
    for (const f of ["index.tsx", "new.tsx", "[id].tsx"]) expect(read(dir, "forum", f)).toContain('t("news.forum.note")');
    expect(read(dir, "forum", "new.tsx")).toContain('t("news.forum.signIn")');
    expect(read(dir, "forum", "[id].tsx")).toContain('t("news.forum.signIn")');
  });

  it("offer no way to edit a post, and never ask the tables directly", () => {
    const api = fs.readFileSync(path.join(__dirname, "..", "features", "forum", "api.ts"), "utf8");
    expect(api).not.toMatch(/\.from\("forum_/);
    expect(api).not.toMatch(/update|edit/i);
    expect([...api.matchAll(/supabase\.rpc\("([a-z_]+)"/g)].map((m) => m[1]).sort()).toEqual(["add_forum_reply", "add_forum_topic", "delete_forum_post", "get_forum_topic", "list_forum_replies", "list_forum_topics", "report_forum_post"]);
  });
});
