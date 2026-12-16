// Ask-the-DRHP in the app (pure helpers, unit-tested). The answer comes from the `ask-drhp` Edge Function, which
// answers only from pages of the uploaded offer document and names them. This file reads its response strictly
// and turns failures into plain messages.
import type { InstantCard } from "@/features/ipos/askInstant";
import type { Translate, TranslationKey } from "@/lib/i18n";
import { en } from "@/lib/i18n/en";

/** English wording, for pure helpers called without the person's language (tests, server-matching text). */
export const enT: Translate = (key, vars) => (vars ? en[key].replace(/\{(\w+)\}/g, (whole: string, name: string) => (name in vars ? String(vars[name]) : whole)) : en[key]);

export interface AskAction {
  label: string;
  route: string;
}

export interface AskDocument {
  id: string;
  docType: "drhp" | "rhp" | "prospectus";
  filePath: string;
  pageCount: number | null;
}

export interface AskResult {
  outcome: "answered" | "not_found" | "refused";
  answer: string;
  pages: number[];
  document: AskDocument | null;
  actions: AskAction[];
  disclaimer: string | null;
  remaining: number | null;
}

/** Same questions the server suggests (supabase/functions/_shared/drhp-chat.ts); a test keeps the two identical. */
export const SUGGESTED_QUESTIONS = [
  "Where will the money be used?",
  "Is it a fresh issue or an offer for sale?",
  "What does the company do?",
  "What are the main risks?",
  "Who are the promoters?",
  "How have revenue and profit changed?",
  "What are the company's strengths?",
  "What is the price band and minimum investment?",
  "What are the important dates?",
  "How much debt does the company have?",
  "Who is the registrar and lead manager?",
  "How are shares reserved for each investor type?",
];

export const MAX_QUESTION_CHARS = 500;

/** Shown at the top of the chat, always visible. Have legal advice before changing it. */
export const CHAT_NOTICE: string = en["ipoDetail.ask.notice"];

/** The short form, on the IPO page card. */
export const CHAT_NOTICE_SHORT: string = en["ipoDetail.ask.noticeShort"];

/** Routes the server may send as buttons. Anything else is dropped, so a response can never navigate somewhere unexpected. */
const ALLOWED_ROUTES = new Set(["/business/eligibility", "/business/issue-cost", "/business/readiness", "/business/book-call"]);
const DOC_TYPES = ["drhp", "rhp", "prospectus"] as const;

const str = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** The function's JSON → AskResult, or null when it is not a usable answer. */
export function parseAskResponse(raw: unknown): AskResult | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const outcome = o.outcome === "answered" || o.outcome === "not_found" || o.outcome === "refused" ? o.outcome : null;
  const answer = str(o.answer, 4000);
  if (!outcome || !answer) return null;

  let document: AskDocument | null = null;
  if (o.document && typeof o.document === "object") {
    const d = o.document as Record<string, unknown>;
    const docType = DOC_TYPES.find((t) => t === d.doc_type);
    const filePath = str(d.file_path, 200);
    if (docType && typeof d.id === "string" && /^[a-z0-9/_.-]+\.pdf$/.test(filePath) && !filePath.includes("..")) {
      document = { id: d.id, docType, filePath, pageCount: typeof d.page_count === "number" ? d.page_count : null };
    }
  }
  const maxPage = document?.pageCount ?? 5000;
  const pages = outcome === "answered" && Array.isArray(o.pages) ? [...new Set(o.pages.filter((p): p is number => typeof p === "number" && Number.isInteger(p) && p >= 1 && p <= maxPage))].sort((a, b) => a - b).slice(0, 12) : [];
  const actions = Array.isArray(o.actions)
    ? (o.actions as unknown[])
        .map((a) => (a && typeof a === "object" ? { label: str((a as Record<string, unknown>).label, 40), route: str((a as Record<string, unknown>).route, 60) } : { label: "", route: "" }))
        .filter((a) => a.label && ALLOWED_ROUTES.has(a.route))
        .slice(0, 3)
    : [];
  return { outcome, answer, pages, document, actions, disclaimer: str(o.disclaimer, 400) || null, remaining: typeof o.remaining === "number" && o.remaining >= 0 ? Math.floor(o.remaining) : null };
}

export type AskFailure = "limit" | "no_document" | "not_configured" | "sign_in" | "busy" | "bad_question" | "offline" | "not_available";

const FAILURE_KEY: Record<AskFailure, TranslationKey> = {
  limit: "ipoDetail.chat.fail.limit",
  no_document: "ipoDetail.chat.fail.noDocument",
  not_configured: "ipoDetail.chat.fail.notConfigured",
  sign_in: "ipoDetail.chat.fail.signIn",
  busy: "ipoDetail.chat.fail.busy",
  bad_question: "ipoDetail.chat.fail.badQuestion",
  offline: "ipoDetail.chat.fail.offline",
  not_available: "ipoDetail.chat.fail.notAvailable",
};
const fail = (kind: AskFailure) => en[FAILURE_KEY[kind]];

/** A failure message in the person's language. A message the server wrote itself is shown as it came. */
export function failureText(kind: AskFailure, message: string, t: Translate): string {
  return message === fail(kind) ? t(FAILURE_KEY[kind]) : message;
}

/** What went wrong, from the HTTP status and body of a failed call. */
export function classifyFailure(status: number | null, body: unknown): { kind: AskFailure; message: string } {
  const o = (body && typeof body === "object" ? body : {}) as { error?: unknown; details?: { code?: unknown } };
  const serverMessage = typeof o.error === "string" ? o.error : "";
  const code = typeof o.details?.code === "string" ? o.details.code : "";
  if (status === null) return { kind: "offline", message: fail("offline") };
  if (status === 429 || code === "daily_limit") return { kind: "limit", message: serverMessage || fail("limit") };
  if (status === 422 || code === "no_document") return { kind: "no_document", message: fail("no_document") };
  if (status === 503 || code === "not_configured") return { kind: "not_configured", message: fail("not_configured") };
  if (status === 401 || status === 403) return { kind: "sign_in", message: fail("sign_in") };
  if (status === 400) return { kind: "bad_question", message: serverMessage || fail("bad_question") };
  if (status === 404) return { kind: "not_available", message: fail("not_available") };
  return { kind: "busy", message: fail("busy") };
}

/** Why this question cannot be sent, or null. The server checks again. */
export function checkQuestion(q: string): string | null {
  const t = q.trim();
  if (t.length < 3) return "Type a question.";
  if (t.length > MAX_QUESTION_CHARS) return `Keep the question under ${MAX_QUESTION_CHARS} characters.`;
  return null;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  /** For an answer: the question it answers (used for follow-up questions and feedback). */
  question?: string;
  result?: AskResult;
  /** Answered at once from the IPO data (askInstant.ts) instead of by the AI. */
  instant?: InstantCard;
  /** A failed call: shown as a notice, not as an answer. */
  failure?: AskFailure;
}

/** "1 question left today" / "5 questions left today"; null when unknown or plenty. */
export function remainingLabel(remaining: number | null, t: Translate = enT): string | null {
  if (remaining === null || remaining > 5) return null;
  if (remaining === 0) return t("ipoDetail.chat.remainingLast");
  return t(remaining === 1 ? "ipoDetail.chat.remainingOne" : "ipoDetail.chat.remainingMany", { n: remaining });
}
