// Discussion forum: what the server sends, what may be typed, and the wording of failures. Pure.
// The rules are the same as for IPO comments and the server checks all of them again.
import { classifyCommentError, cleanBody, type CommentFailure } from "@/features/comments/comments";

export const FORUM_CATEGORIES = [
  { key: "general", label: "General", hint: "Anything about IPOs" },
  { key: "basics", label: "New to IPOs", hint: "How applying, allotment and listing work" },
  { key: "sme", label: "SME IPOs", hint: "SME issues and the SME platforms" },
  { key: "allotment", label: "Allotment", hint: "Allotment status, refunds and demat credit" },
  { key: "listing", label: "Listing day", hint: "Listing prices and what happens after" },
  { key: "business", label: "Getting listed", hint: "For owners preparing their company" },
] as const;
export type ForumCategory = (typeof FORUM_CATEGORIES)[number]["key"];

export const TITLE_MIN = 8;
export const TITLE_MAX = 120;
export const TOPIC_BODY_MAX = 1500;
export const REPLY_MAX = 800;
export const BODY_MIN = 2;
export const TOPICS_PAGE = 20;
export const REPLIES_PAGE = 50;

export const FORUM_NOTE = "Posts are the personal views of app users, not advice from Be IPO Ready. Please be respectful. Links, phone numbers and paid tips are not allowed.";
export const FORUM_POSTING_NOTE = "Your name and profile picture are shown with your post.";
export const SIGN_IN_TO_POST = "Create an account or sign in to start a topic or reply. Everyone can read.";

export function isCategory(v: unknown): v is ForumCategory {
  return typeof v === "string" && FORUM_CATEGORIES.some((c) => c.key === v);
}

export function categoryLabel(key: string): string {
  return FORUM_CATEGORIES.find((c) => c.key === key)?.label ?? "General";
}

export interface ForumTopic {
  id: string;
  category: ForumCategory;
  title: string;
  body: string;
  authorName: string;
  authorAvatar: string | null;
  createdAt: string;
  lastActivityAt: string;
  replies: number;
  mine: boolean;
  /** Hidden after reports; only its writer still sees it. */
  hidden: boolean;
}

export interface ForumReply {
  id: string;
  body: string;
  authorName: string;
  authorAvatar: string | null;
  createdAt: string;
  mine: boolean;
  hidden: boolean;
}

const str = (v: unknown, max: number): string | null => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);
const time = (v: unknown): string | null => {
  const s = str(v, 40);
  return s && !Number.isNaN(Date.parse(s)) ? s : null;
};

export function parseTopic(raw: unknown): ForumTopic | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id, 60);
  const title = str(r.title, TITLE_MAX + 10);
  const body = str(r.body, TOPIC_BODY_MAX + 20);
  const createdAt = time(r.created_at);
  if (!id || !title || !body || !createdAt) return null;
  const replies = typeof r.replies === "number" && Number.isFinite(r.replies) && r.replies > 0 ? Math.floor(r.replies) : 0;
  return { id, category: isCategory(r.category) ? r.category : "general", title, body, authorName: str(r.author_name, 60) ?? "App user", authorAvatar: str(r.author_avatar, 600), createdAt, lastActivityAt: time(r.last_activity_at) ?? createdAt, replies, mine: r.mine === true, hidden: r.hidden === true };
}

export function parseReply(raw: unknown): ForumReply | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id, 60);
  const body = str(r.body, REPLY_MAX + 20);
  const createdAt = time(r.created_at);
  if (!id || !body || !createdAt) return null;
  return { id, body, authorName: str(r.author_name, 60) ?? "App user", authorAvatar: str(r.author_avatar, 600), createdAt, mine: r.mine === true, hidden: r.hidden === true };
}

function parseList<T extends { id: string }>(raw: unknown, one: (r: unknown) => T | null): T[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of raw) {
    const p = one(item);
    if (p && !seen.has(p.id)) {
      seen.add(p.id);
      out.push(p);
    }
  }
  return out;
}
export const parseTopics = (raw: unknown) => parseList(raw, parseTopic);
export const parseReplies = (raw: unknown) => parseList(raw, parseReply);

const LINK = /(https?:\/\/|www\.|\bt\.me\/|\bwa\.me\/|\.(com|in|net|org|io|co)(\b|\/))/i;
const PHONE = /(^|[^0-9])[6-9][0-9]{4}[ -]?[0-9]{5}([^0-9]|$)/;
const NO_LINKS = "Links and phone numbers are not allowed.";

export function cleanTitle(input: string): string {
  return (input ?? "").replace(/\s+/g, " ").trim();
}

/** Why this title cannot be posted, as a sentence; null if it can. */
export function titleProblem(input: string): string | null {
  const t = cleanTitle(input);
  if (t.length < TITLE_MIN) return `Write a title of at least ${TITLE_MIN} characters.`;
  if (t.length > TITLE_MAX) return `Keep the title within ${TITLE_MAX} characters.`;
  if (LINK.test(t) || PHONE.test(t)) return NO_LINKS;
  return null;
}

/** Why this text cannot be posted, as a sentence; null if it can. `max` is 1500 for a topic and 800 for a reply. */
export function postProblem(input: string, max: number): string | null {
  const body = cleanBody(input);
  if (body.length < BODY_MIN) return "Write something first.";
  if (body.length > max) return `Keep it within ${max} characters.`;
  if (LINK.test(body) || PHONE.test(body)) return NO_LINKS;
  return null;
}

/** "40 left", shown only when the limit is near. */
export function leftText(input: string, max: number): string | null {
  const left = max - cleanBody(input).length;
  return left <= 60 ? (left >= 0 ? `${left} left` : `${-left} too many`) : null;
}

export type ForumFailure = CommentFailure | "title" | "category";

export const FORUM_FAILURE_TEXT: Record<ForumFailure, string> = {
  sign_in: SIGN_IN_TO_POST,
  empty: "Write something first.",
  too_long: "That is too long. Please shorten it.",
  has_link: NO_LINKS,
  rate: "You are posting quickly. Please wait a few minutes and try again.",
  duplicate: "You already posted this.",
  own: "This is your own post. You can delete it instead.",
  not_found: "That post is no longer there.",
  not_set_up: "The forum is being set up. Please try again shortly.",
  offline: "Couldn't reach the server. Check your connection and try again.",
  failed: "Something went wrong. Please try again.",
  title: `The title must be ${TITLE_MIN} to ${TITLE_MAX} characters.`,
  category: "Choose a category for your topic.",
};

export function classifyForumError(e: { message?: string | null; code?: string | null } | null | undefined): ForumFailure {
  const text = `${e?.code ?? ""} ${e?.message ?? ""}`;
  if (/TITLE_TOO_SHORT|TITLE_TOO_LONG/.test(text)) return "title";
  if (/INVALID_CATEGORY/.test(text)) return "category";
  if (/TOPIC_NOT_FOUND/.test(text)) return "not_found";
  return classifyCommentError(e);
}

/** "No replies", "1 reply", "12 replies" */
export function repliesText(n: number): string {
  return n <= 0 ? "No replies yet" : n === 1 ? "1 reply" : `${n} replies`;
}
