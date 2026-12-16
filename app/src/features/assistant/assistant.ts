// The home-screen AI assistant in the app (pure helpers, unit-tested). Answers come from the `ask-assistant` Edge
// Function, which looks things up in the app's IPO data with Claude. This file reads its response strictly, builds
// the conversation history sent with each question, and lists the ready questions.
import type { AskAction, AskFailure } from "@/features/ipos/ask";
import type { TranslationKey } from "@/lib/i18n";

export const ASSISTANT_MAX_QUESTION = 500;
/** Earlier turns sent with a question so follow-ups make sense (the server keeps at most this many too). */
const HISTORY_TURNS = 6;

/** Ready questions: on the home card (first three) and the assistant's welcome (all). */
export const STARTERS: TranslationKey[] = [
  "assistant.q.openNow",
  "assistant.q.thisWeek",
  "assistant.q.smeMonth",
  "assistant.q.bestListings",
  "assistant.q.sector",
  "assistant.q.news",
  "assistant.q.anchor",
  "assistant.q.allotment",
];

export interface IpoLink {
  slug: string;
  name: string;
}

export interface AssistantResult {
  outcome: "answered" | "refused";
  answer: string;
  ipos: IpoLink[];
  actions: AskAction[];
  remaining: number | null;
}

export interface AssistantMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  result?: AssistantResult;
  failure?: AskFailure;
}

/** Routes the server may send as buttons; anything else is dropped. */
const ALLOWED_ROUTES = new Set(["/business/eligibility", "/business/issue-cost", "/business/readiness", "/business/book-call"]);
const SLUG = /^[a-z0-9][a-z0-9-]{0,120}$/;
const str = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** The function's JSON → AssistantResult, or null when it is not a usable answer. */
export function parseAssistantResponse(raw: unknown): AssistantResult | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const outcome = o.outcome === "answered" || o.outcome === "refused" ? o.outcome : null;
  const answer = str(o.answer, 8000);
  if (!outcome || !answer) return null;
  const ipos: IpoLink[] = [];
  if (Array.isArray(o.ipos)) {
    for (const item of o.ipos) {
      if (!item || typeof item !== "object") continue;
      const slug = str((item as Record<string, unknown>).slug, 120);
      const name = str((item as Record<string, unknown>).name, 80);
      if (SLUG.test(slug) && name && !ipos.some((i) => i.slug === slug)) ipos.push({ slug, name });
    }
  }
  const actions = Array.isArray(o.actions)
    ? (o.actions as unknown[])
        .map((a) => (a && typeof a === "object" ? { label: str((a as Record<string, unknown>).label, 40), route: str((a as Record<string, unknown>).route, 60) } : { label: "", route: "" }))
        .filter((a) => a.label && ALLOWED_ROUTES.has(a.route))
        .slice(0, 3)
    : [];
  return { outcome, answer, ipos: ipos.slice(0, 12), actions, remaining: typeof o.remaining === "number" && o.remaining >= 0 ? Math.floor(o.remaining) : null };
}

/** The conversation so far, as the server takes it: answered turns only, newest last. */
export function historyFor(messages: AssistantMessage[]): { role: "user" | "assistant"; text: string }[] {
  const out: { role: "user" | "assistant"; text: string }[] = [];
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    const next = messages[i + 1];
    // A question counts only with the answer that followed it; failures are left out.
    if (m.role === "user" && next?.role === "assistant" && next.result) out.push({ role: "user", text: m.text }, { role: "assistant", text: next.result.answer });
  }
  return out.slice(-HISTORY_TURNS * 2);
}

export function checkAssistantQuestion(q: string): boolean {
  const t = q.trim();
  return t.length >= 2 && t.length <= ASSISTANT_MAX_QUESTION;
}
