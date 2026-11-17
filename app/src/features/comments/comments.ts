// Comments on an IPO: what the server sends, what may be typed, and the wording of failures. Pure.

export const MAX_COMMENT_LENGTH = 500;
export const MIN_COMMENT_LENGTH = 2;
export const PAGE_SIZE = 30;

export const COMMENTS_NOTE = "Comments are the personal views of app users, not advice from Be IPO Ready. Please be respectful. Links, phone numbers and paid tips are not allowed.";
export const POSTING_NOTE = "Your name and profile picture are shown with your comment.";
export const SIGN_IN_TO_COMMENT = "Create an account or sign in to write a comment. Everyone can read.";

export interface Comment {
  id: string;
  body: string;
  authorName: string;
  /** "preset:<key>" or an https picture address, as stored when the comment was posted. */
  authorAvatar: string | null;
  createdAt: string;
  mine: boolean;
  /** Hidden after reports; only its writer still sees it. */
  hidden: boolean;
}

const str = (v: unknown, max: number): string | null => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);

/** One row from the server. null if it cannot be read. */
export function parseComment(raw: unknown): Comment | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id, 60);
  const body = str(r.body, MAX_COMMENT_LENGTH + 20);
  const createdAt = str(r.created_at, 40);
  if (!id || !body || !createdAt || Number.isNaN(Date.parse(createdAt))) return null;
  return { id, body, authorName: str(r.author_name, 60) ?? "App user", authorAvatar: str(r.author_avatar, 600), createdAt, mine: r.mine === true, hidden: r.hidden === true };
}

export function parseComments(raw: unknown): Comment[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Comment[] = [];
  for (const item of raw) {
    const c = parseComment(item);
    if (c && !seen.has(c.id)) {
      seen.add(c.id);
      out.push(c);
    }
  }
  return out;
}

/** What will be sent: spaces tidied, at most one blank line in a row. */
export function cleanBody(input: string): string {
  return (input ?? "")
    .replace(/[ \t]+/g, " ")
    .replace(/(\s*\n\s*){3,}/g, "\n\n")
    .trim();
}

const LINK = /(https?:\/\/|www\.|\bt\.me\/|\bwa\.me\/|\.(com|in|net|org|io|co)(\b|\/))/i;
const PHONE = /(^|[^0-9])[6-9][0-9]{4}[ -]?[0-9]{5}([^0-9]|$)/;

/** Why this text cannot be posted, as a sentence; null if it can. The server checks the same things again. */
export function bodyProblem(input: string): string | null {
  const body = cleanBody(input);
  if (body.length < MIN_COMMENT_LENGTH) return "Write something first.";
  if (body.length > MAX_COMMENT_LENGTH) return `Keep it within ${MAX_COMMENT_LENGTH} characters.`;
  if (LINK.test(body) || PHONE.test(body)) return "Links and phone numbers are not allowed in comments.";
  return null;
}

/** "480 left", shown only when the limit is near. */
export function remainingText(input: string): string | null {
  const left = MAX_COMMENT_LENGTH - cleanBody(input).length;
  return left <= 60 ? (left >= 0 ? `${left} left` : `${-left} too many`) : null;
}

export const REPORT_REASONS = [
  { value: "spam", label: "Spam or advertising" },
  { value: "tips", label: "Paid tips or a group invite" },
  { value: "abuse", label: "Abusive or hateful" },
  { value: "false", label: "False or misleading" },
  { value: "other", label: "Something else" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["value"];

export type CommentFailure = "sign_in" | "empty" | "too_long" | "has_link" | "rate" | "duplicate" | "own" | "not_found" | "not_set_up" | "offline" | "failed";

export const COMMENT_FAILURE_TEXT: Record<CommentFailure, string> = {
  sign_in: SIGN_IN_TO_COMMENT,
  empty: "Write something first.",
  too_long: `Keep it within ${MAX_COMMENT_LENGTH} characters.`,
  has_link: "Links and phone numbers are not allowed in comments.",
  rate: "You are posting quickly. Please wait a few minutes and try again.",
  duplicate: "You already posted this.",
  own: "This is your own comment. You can delete it instead.",
  not_found: "That comment is no longer there.",
  not_set_up: "Comments are being set up. Please try again shortly.",
  offline: "Couldn't reach the server. Check your connection and try again.",
  failed: "Something went wrong. Please try again.",
};

export function classifyCommentError(e: { message?: string | null; code?: string | null } | null | undefined): CommentFailure {
  const text = `${e?.code ?? ""} ${e?.message ?? ""}`;
  if (/SIGN_IN_REQUIRED|NOT_AUTHENTICATED/.test(text)) return "sign_in";
  if (/COMMENT_EMPTY/.test(text)) return "empty";
  if (/COMMENT_TOO_LONG/.test(text)) return "too_long";
  if (/COMMENT_HAS_LINK/.test(text)) return "has_link";
  if (/COMMENT_RATE_LIMIT|REPORT_RATE_LIMIT/.test(text)) return "rate";
  if (/COMMENT_DUPLICATE/.test(text)) return "duplicate";
  if (/OWN_COMMENT/.test(text)) return "own";
  if (/COMMENT_NOT_FOUND|IPO_NOT_FOUND/.test(text)) return "not_found";
  if (/PGRST202|42883|42P01/.test(text) || /could not find the function/i.test(text)) return "not_set_up";
  if (/network request failed|failed to fetch|timeout/i.test(text)) return "offline";
  return "failed";
}

/** "3" or "99+" for the badge on the icon; nothing for zero. */
export function countBadge(n: number | null | undefined): string | null {
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) return null;
  return n > 99 ? "99+" : String(Math.floor(n));
}
