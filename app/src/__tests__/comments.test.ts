/// <reference types="node" />
// Comments on an IPO: what may be typed, what the server sends, and that the app and the database agree.
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";

import { bodyProblem, classifyCommentError, cleanBody, COMMENT_FAILURE_TEXT, COMMENTS_NOTE, countBadge, MAX_COMMENT_LENGTH, PAGE_SIZE, parseComment, parseComments, POSTING_NOTE, remainingText, REPORT_REASONS } from "@/features/comments/comments";

const ROOT = join(__dirname, "..", "..", "..");
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), "utf8");
const SQL = read("supabase", "migrations", "20261117000900_ipo_comments.sql");
const row = (over: Record<string, unknown> = {}) => ({ id: "c1", body: "Good order book", author_name: "Asha Patel", author_avatar: "preset:rupee_eyes", created_at: "2026-11-17T10:00:00+00:00", mine: false, hidden: false, ...over });

describe("writing a comment", () => {
  it("tidies spaces and blank lines", () => {
    expect(cleanBody("  Strong   order book,\n\n\n\n good promoters.  ")).toBe("Strong order book,\n\ngood promoters.");
    expect(cleanBody("one\ntwo")).toBe("one\ntwo");
    expect(cleanBody("")).toBe("");
  });

  it("needs 2 to 500 characters", () => {
    expect(bodyProblem(" a ")).toBe("Write something first.");
    expect(bodyProblem("ok")).toBeNull();
    expect(bodyProblem("x".repeat(500))).toBeNull();
    expect(bodyProblem("x".repeat(501))).toBe("Keep it within 500 characters.");
    expect(MAX_COMMENT_LENGTH).toBe(500);
    expect(SQL).toContain("check (char_length(body) between 1 and 500)");
    expect(SQL).toContain("if char_length(v_body) > 500 then raise exception 'COMMENT_TOO_LONG'");
  });

  it("refuses links and phone numbers, and lets ordinary numbers through", () => {
    for (const bad of ["join https://t.me/tips", "visit www.sure-shot.co now", "call 98765 43210 for tips", "whatsapp 9876543210", "check sureprofit.com", "t.me/freetips", "wa.me/919876543210", "mail me at a@b.in"]) {
      expect(bodyProblem(bad)).toBe("Links and phone numbers are not allowed in comments.");
    }
    for (const fine of ["Applied 2 lots at 105, issue size 100 200 300 crore, listing 2026", "GMP is 45 today, up from 30", "Revenue 1,20,000 lakh in FY2026", "P/E of 24.5 looks fair. Coming in strong", "Subscribed 1234567890123 times? no way"]) {
      expect(bodyProblem(fine)).toBeNull();
    }
  });

  it("shows how many characters are left only near the limit", () => {
    expect(remainingText("short")).toBeNull();
    expect(remainingText("x".repeat(450))).toBe("50 left");
    expect(remainingText("x".repeat(500))).toBe("0 left");
    expect(remainingText("x".repeat(510))).toBe("10 too many");
  });
});

describe("reading comments", () => {
  it("reads a row from the server", () => {
    expect(parseComment(row())).toEqual({ id: "c1", body: "Good order book", authorName: "Asha Patel", authorAvatar: "preset:rupee_eyes", createdAt: "2026-11-17T10:00:00+00:00", mine: false, hidden: false });
    expect(parseComment(row({ mine: true, hidden: true, author_avatar: null, author_name: null }))).toMatchObject({ mine: true, hidden: true, authorAvatar: null, authorName: "App user" });
  });

  it("drops rows it cannot read and repeated rows", () => {
    expect(parseComments([row(), row(), row({ id: "c2", body: "" }), row({ id: "c3", created_at: "yesterday" }), null, "x", row({ id: "c4", mine: "yes" })]).map((c) => [c.id, c.mine])).toEqual([["c1", false], ["c4", false]]);
    expect(parseComments(null)).toEqual([]);
    expect(parseComments({ rows: [] })).toEqual([]);
  });

  it("the app never receives who wrote a comment beyond name and picture", () => {
    const returns = /create or replace function public\.list_ipo_comments[\s\S]*?returns table \(([^)]+)\)/.exec(SQL)?.[1] ?? "";
    expect(returns.split(",").map((c) => c.trim().split(" ")[0])).toEqual(["id", "body", "author_name", "author_avatar", "created_at", "mine", "hidden"]);
    expect(returns).not.toMatch(/user_id|email|phone/);
    expect(SQL).toContain("revoke all on public.ipo_comments, public.ipo_comment_reports from anon, authenticated;");
  });

  it("the badge shows a count, capped, and nothing for zero", () => {
    expect(countBadge(0)).toBeNull();
    expect(countBadge(null)).toBeNull();
    expect(countBadge(7)).toBe("7");
    expect(countBadge(99)).toBe("99");
    expect(countBadge(100)).toBe("99+");
    expect(PAGE_SIZE).toBe(30);
  });
});

describe("rules", () => {
  it("a guest can read but not write or report; the database enforces it", () => {
    for (const fn of ["add_ipo_comment", "report_ipo_comment"]) {
      const body = SQL.slice(SQL.indexOf(`create or replace function public.${fn}(`));
      expect(body.slice(0, 1200)).toContain("private.require_full_account()");
    }
    const screen = read("app", "src", "app", "(tabs)", "(home,watchlist,allotment,profile,business)", "comments", "[slug].tsx");
    expect(screen).toContain('{t("news.comments.signIn")}');
    expect(screen).toContain("isGuestUser(user)");
  });

  it("the name shown is never an e-mail address and the picture is one of ours or an https address", () => {
    expect(SQL).toContain("split_part(coalesce(p_name, ''), '@', 1)");
    expect(SQL).toContain("'^preset:[a-z_]{2,30}$'");
    expect(SQL).toMatch(/\^https:\/\//);
  });

  it("there is a limit on how fast one can post, and three reports hide a comment", () => {
    expect(SQL).toContain("if v_recent >= 5 then raise exception 'COMMENT_RATE_LIMIT'");
    expect(SQL).toContain("if v_reports >= 3 then");
    expect(REPORT_REASONS.map((r) => r.value)).toEqual(["spam", "tips", "abuse", "false", "other"]);
  });

  it("every error the database raises has a sentence in the app", () => {
    const pairs: [string, keyof typeof COMMENT_FAILURE_TEXT][] = [["SIGN_IN_REQUIRED", "sign_in"], ["COMMENT_EMPTY", "empty"], ["COMMENT_TOO_LONG", "too_long"], ["COMMENT_HAS_LINK", "has_link"], ["COMMENT_RATE_LIMIT", "rate"], ["REPORT_RATE_LIMIT", "rate"], ["COMMENT_DUPLICATE", "duplicate"], ["OWN_COMMENT", "own"], ["COMMENT_NOT_FOUND", "not_found"], ["IPO_NOT_FOUND", "not_found"]];
    // SIGN_IN_REQUIRED is raised by the shared "real account" check, defined with the family tracker
    const shared = read("supabase", "migrations", "20261117000200_family_allotment_tracker.sql");
    for (const [code, kind] of pairs) {
      expect(code === "SIGN_IN_REQUIRED" ? shared : SQL).toContain(`'${code}'`);
      expect(classifyCommentError({ message: code })).toBe(kind);
    }
    expect(classifyCommentError({ code: "PGRST202", message: "Could not find the function public.list_ipo_comments" })).toBe("not_set_up");
    expect(classifyCommentError({ message: "Network request failed" })).toBe("offline");
    expect(classifyCommentError(null)).toBe("failed");
    for (const t of Object.values(COMMENT_FAILURE_TEXT)) expect(t).not.toMatch(/[A-Z]{4,}_[A-Z]+/);
  });

  it("people are told the comments are personal views and that their name is shown", () => {
    expect(COMMENTS_NOTE).toMatch(/not advice from Be IPO Ready/);
    expect(POSTING_NOTE).toMatch(/name and profile picture are shown/);
  });
});

describe("the screens", () => {
  it("the comment icon sits with calendar, share and watchlist bookmark on the IPO page and opens the comments", () => {
    const header = read("app", "src", "features", "ipos", "components", "detail", "DetailHeader.tsx");
    const order = ["chatbubble-ellipses-outline", "calendar-outline", "share-social-outline", "bookmark-outline"].map((icon) => header.indexOf(icon));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(header).toContain('pathname: "/comments/[slug]"');
  });

  it("each comment shows the writer's picture and name; own comments can be deleted, others reported", () => {
    const screen = read("app", "src", "app", "(tabs)", "(home,watchlist,allotment,profile,business)", "comments", "[slug].tsx");
    expect(screen).toMatch(/<Avatar\s+value=\{item\.authorAvatar\}\s+name=\{item\.authorName\}\s+size=\{36\}\s*\/>/);
    expect(screen).toContain("item.mine ? confirmDelete(item) : askReport(item)");
    expect(screen).toContain('{t("news.comments.note")}');
  });

  it("analytics never carry the text of a comment", () => {
    const screen = read("app", "src", "app", "(tabs)", "(home,watchlist,allotment,profile,business)", "comments", "[slug].tsx");
    const calls = [...screen.matchAll(/track\("[a-z_]+", \{([^}]*)\}/g)].map((m) => m[1]);
    expect(calls).toHaveLength(2);
    for (const props of calls) expect(props).not.toMatch(/body|text:|name/);
  });
});
