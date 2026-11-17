// Rules of the allotment checker that do not need the database or the network, so they can be tested on their own:
// what a request may contain, when a saved result is fresh enough to be returned without asking the registrar
// again, what is stored after a lookup, and what a push message says.
import type { AllotmentResult } from "./registrars.ts";

/** What is stored in public.ipo_applications.status. `not_found` and `error` are kept for older app versions. */
export type StoredStatus = "pending" | "allotted" | "partial" | "not_allotted" | "not_applied" | "not_found" | "manual" | "error";
/** What the app is told. */
export type UserStatus = "allotted" | "partial" | "not_allotted" | "not_applied" | "pending" | "lookup_failed" | "manual";

export const MAX_PANS_PER_CHECK = 10;
/** A whole family check must finish inside this, leaving room before the platform's own limit. */
export const CHECK_BUDGET_MS = 110_000;
/** The longest a lookup waits for its turn at a registrar before it gives up and says "try again". */
export const MAX_TURN_WAIT_MS = 8_000;

const RETRY_NOT_FOUND_MIN = 40;
const RETRY_ERROR_MIN = 30;
const RECHECK_NOT_APPLIED_MIN = 180;
/** "No application found" is looked at again until this many days after the allotment date, in case the registrar loaded its data in parts. */
const NOT_APPLIED_WINDOW_DAYS = 2;
/** Minimum gap before the same person and IPO are asked again by hand. Not a daily limit: there is none. */
const COOLDOWN_NO_RESULT_S = 120;
const COOLDOWN_FAILED_S = 20;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export function userStatus(stored: string | null | undefined): UserStatus {
  switch (stored) {
    case "allotted":
    case "partial":
    case "not_allotted":
    case "not_applied":
    case "manual":
      return stored;
    case "error":
      return "lookup_failed";
    default:
      return "pending"; // pending, not_found, and anything unknown
  }
}

export type CheckRequest =
  | { kind: "application"; applicationId: string }
  | { kind: "family"; ipoId: string; panIds: string[] }
  | { kind: "invalid"; message: string };

/** What the app may ask for. Raw PANs, registrar names and issue ids are never accepted from the app. */
export function parseCheckRequest(body: unknown): CheckRequest {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { kind: "invalid", message: "Request body must be an object" };
  const b = body as Record<string, unknown>;
  if (b.ipo_id !== undefined || b.pan_ids !== undefined) {
    if (!isUuid(b.ipo_id)) return { kind: "invalid", message: "ipo_id is not valid" };
    if (!Array.isArray(b.pan_ids) || b.pan_ids.length === 0) return { kind: "invalid", message: "pan_ids must list at least one family member" };
    if (b.pan_ids.length > 50) return { kind: "invalid", message: `Select up to ${MAX_PANS_PER_CHECK} family members at a time` };
    if (!b.pan_ids.every(isUuid)) return { kind: "invalid", message: "pan_ids is not valid" };
    const unique = [...new Set((b.pan_ids as string[]).map((id) => id.toLowerCase()))];
    if (unique.length > MAX_PANS_PER_CHECK) return { kind: "invalid", message: `Select up to ${MAX_PANS_PER_CHECK} family members at a time` };
    return { kind: "family", ipoId: (b.ipo_id as string).toLowerCase(), panIds: unique };
  }
  if (b.application_id !== undefined) {
    if (!isUuid(b.application_id)) return { kind: "invalid", message: "application_id is not valid" };
    return { kind: "application", applicationId: b.application_id.toLowerCase() };
  }
  return { kind: "invalid", message: "ipo_id and pan_ids are required" };
}

export interface SavedState {
  status: string;
  last_checked_at: string | null;
}

/**
 * Whether a check asked for by hand should go to the registrar, or the saved result is returned.
 * A final result is never asked for again. Otherwise there is a short gap between two lookups of the same
 * person and IPO, so repeated taps do not turn into repeated registrar requests.
 */
export function savedDecision(saved: SavedState, automatic: boolean, nowMs: number): { lookup: boolean; retryAfterSeconds?: number } {
  if (saved.status === "allotted" || saved.status === "partial" || saved.status === "not_allotted") return { lookup: false };
  if (!automatic) return { lookup: false };
  const last = saved.last_checked_at ? Date.parse(saved.last_checked_at) : NaN;
  if (!Number.isFinite(last)) return { lookup: true };
  const gap = saved.status === "error" ? COOLDOWN_FAILED_S : saved.status === "manual" || saved.status === "pending" ? 0 : COOLDOWN_NO_RESULT_S;
  const waited = (nowMs - last) / 1000;
  if (waited >= gap) return { lookup: true };
  return { lookup: false, retryAfterSeconds: Math.max(1, Math.ceil(gap - waited)) };
}

/** yyyy-mm-dd plus n days. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export interface Outcome {
  status: StoredStatus;
  nextCheckAt: string | null;
  /** Nothing more will be checked for this application. */
  final: boolean;
  /** Which push, if any, this outcome calls for. */
  push: "result" | "not_applied" | "manual" | null;
}

/** What to store after a lookup. An error or an unclear answer is never stored as "not allotted". */
export function outcomeOf(result: AllotmentResult, ctx: { allotmentDate: string | null; todayIst: string; nowMs: number }): Outcome {
  const inMinutes = (m: number) => new Date(ctx.nowMs + m * 60_000).toISOString();
  switch (result.status) {
    case "allotted": {
      const got = result.sharesAllotted ?? 0;
      const applied = result.sharesApplied ?? 0;
      return { status: got > 0 && applied > got ? "partial" : "allotted", nextCheckAt: null, final: true, push: "result" };
    }
    case "not_allotted":
      return { status: "not_allotted", nextCheckAt: null, final: true, push: "result" };
    case "not_applied": {
      const stillLoading = ctx.allotmentDate === null || ctx.todayIst <= addDays(ctx.allotmentDate, NOT_APPLIED_WINDOW_DAYS);
      return stillLoading
        ? { status: "not_applied", nextCheckAt: inMinutes(RECHECK_NOT_APPLIED_MIN), final: false, push: null }
        : { status: "not_applied", nextCheckAt: null, final: true, push: "not_applied" };
    }
    case "not_found":
      return { status: "not_found", nextCheckAt: inMinutes(RETRY_NOT_FOUND_MIN), final: false, push: null };
    case "manual":
      return { status: "manual", nextCheckAt: null, final: true, push: "manual" };
    default:
      return { status: "error", nextCheckAt: inMinutes(RETRY_ERROR_MIN), final: false, push: null };
  }
}

export interface PushText {
  title: string;
  body: string;
  dedupeKey: string;
}

/** Push wording. It names the IPO and the family member by their label. It never contains any part of a PAN. */
export function pushText(kind: "result" | "not_applied" | "manual", a: { applicationId: string; ipoName: string; label: string | null; status: StoredStatus; sharesAllotted: number | null; sharesApplied: number | null; registrarName: string | null }): PushText {
  const who = a.label ? `${a.label}: ` : "";
  if (kind === "manual") {
    return { title: `Check your ${a.ipoName} allotment`, body: `${who}${a.registrarName ?? "the registrar"} needs a manual check. Tap to open it.`, dedupeKey: `allotment_manual:${a.applicationId}` };
  }
  if (kind === "not_applied") {
    return { title: `No application found: ${a.ipoName}`, body: `${who}the registrar shows no application for this IPO.`, dedupeKey: `allotment_not_applied:${a.applicationId}` };
  }
  if (a.status === "allotted" || a.status === "partial") {
    const of = a.sharesApplied ? ` of ${a.sharesApplied} applied` : "";
    return {
      title: a.status === "partial" ? `Partly allotted: ${a.ipoName}` : `🎉 Allotted: ${a.ipoName}`,
      body: `${who}${a.sharesAllotted ?? 0} shares allotted${of}. Shares credit to demat before listing.`,
      dedupeKey: `allotment_result:${a.applicationId}`,
    };
  }
  return { title: `Not allotted: ${a.ipoName}`, body: `${who}no allotment this time. Refund/unblock is usually within 1–2 working days.`, dedupeKey: `allotment_result:${a.applicationId}` };
}

/** What is kept from a lookup. The registrar's reply itself is not stored. */
export function storedNote(result: AllotmentResult, driver: string | null): { source: "auto"; driver: string | null; message: string } {
  return { source: "auto", driver, message: result.message.slice(0, 160) };
}

/** A plain sentence for the app, by status. */
export function messageFor(status: UserStatus, o: { registrarName: string | null; allotmentDate: string | null; sharesAllotted: number | null; beforeAllotment?: boolean; retryAfterSeconds?: number }): string {
  switch (status) {
    case "allotted":
      return o.sharesAllotted ? `${o.sharesAllotted} shares allotted` : "Allotted";
    case "partial":
      return o.sharesAllotted ? `Partly allotted: ${o.sharesAllotted} shares` : "Partly allotted";
    case "not_allotted":
      return "Not allotted";
    case "not_applied":
      return "No application found for this PAN";
    case "manual":
      return `${o.registrarName ?? "This registrar"} needs a check on its own page`;
    case "lookup_failed":
      return o.retryAfterSeconds ? `Could not check right now. Try again in ${o.retryAfterSeconds} seconds.` : "Could not check right now. Please try again.";
    default:
      return o.beforeAllotment && o.allotmentDate ? `Allotment is expected on ${o.allotmentDate}` : "Result not available yet. We will keep checking.";
  }
}
