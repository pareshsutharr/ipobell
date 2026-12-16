// Discussion forum: what the server sends, what may be typed, and the wording of failures. Pure.
// The rules are the same as for IPO comments and the server checks all of them again.
import { classifyCommentError, cleanBody, type CommentFailure } from "@/features/comments/comments";
import { englishT } from "@/features/news/topics";
import type { Translate } from "@/lib/i18n";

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

export const FORUM_NOTE = englishT("news.forum.note");
export const FORUM_POSTING_NOTE = englishT("news.forum.postingNote");
export const SIGN_IN_TO_POST = englishT("news.forum.signIn");

export function isCategory(v: unknown): v is ForumCategory {
  return typeof v === "string" && FORUM_CATEGORIES.some((c) => c.key === v);
}

/** The category's name in the person's language. The key is what is stored. */
export function categoryLabel(key: string, t: Translate = englishT): string {
  return t(`news.forum.cat.${isCategory(key) ? key : "general"}`);
}

/** The one-line hint under a category when choosing it. */
export function categoryHint(key: ForumCategory, t: Translate = englishT): string {
  return t(`news.forum.catHint.${key}`);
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

export function cleanTitle(input: string): string {
  return (input ?? "").replace(/\s+/g, " ").trim();
}

/** Why this title cannot be posted, as a sentence; null if it can. */
export function titleProblem(input: string, t: Translate = englishT): string | null {
  const title = cleanTitle(input);
  if (title.length < TITLE_MIN) return t("news.forum.titleShort", { n: TITLE_MIN });
  if (title.length > TITLE_MAX) return t("news.forum.titleLong", { n: TITLE_MAX });
  if (LINK.test(title) || PHONE.test(title)) return t("news.forum.noLinks");
  return null;
}

/** Why this text cannot be posted, as a sentence; null if it can. `max` is 1500 for a topic and 800 for a reply. */
export function postProblem(input: string, max: number, t: Translate = englishT): string | null {
  const body = cleanBody(input);
  if (body.length < BODY_MIN) return t("news.common.writeSomething");
  if (body.length > max) return t("news.common.keepWithin", { n: max });
  if (LINK.test(body) || PHONE.test(body)) return t("news.forum.noLinks");
  return null;
}

/** "40 left", shown only when the limit is near. */
export function leftText(input: string, max: number, t: Translate = englishT): string | null {
  const left = max - cleanBody(input).length;
  return left <= 60 ? (left >= 0 ? t("news.common.left", { n: left }) : t("news.common.tooMany", { n: -left })) : null;
}

export type ForumFailure = CommentFailure | "title" | "category";

const FORUM_FAILURES: ForumFailure[] = ["sign_in", "empty", "too_long", "has_link", "rate", "duplicate", "own", "not_found", "not_set_up", "offline", "failed", "title", "category"];

/** The sentence for a failure, in the person's language. */
export function forumFailureText(kind: ForumFailure, t: Translate = englishT): string {
  return t(`news.forum.fail.${kind}`, { min: TITLE_MIN, max: TITLE_MAX });
}

export function isForumFailure(v: unknown): v is ForumFailure {
  return typeof v === "string" && (FORUM_FAILURES as string[]).includes(v);
}

export const FORUM_FAILURE_TEXT = Object.fromEntries(FORUM_FAILURES.map((k) => [k, forumFailureText(k)])) as Record<ForumFailure, string>;

export function classifyForumError(e: { message?: string | null; code?: string | null } | null | undefined): ForumFailure {
  const text = `${e?.code ?? ""} ${e?.message ?? ""}`;
  if (/TITLE_TOO_SHORT|TITLE_TOO_LONG/.test(text)) return "title";
  if (/INVALID_CATEGORY/.test(text)) return "category";
  if (/TOPIC_NOT_FOUND/.test(text)) return "not_found";
  return classifyCommentError(e);
}

/** "No replies", "1 reply", "12 replies" */
export function repliesText(n: number, t: Translate = englishT): string {
  return n <= 0 ? t("news.forum.replies0") : n === 1 ? t("news.forum.replies1") : t("news.forum.repliesN", { n });
}
