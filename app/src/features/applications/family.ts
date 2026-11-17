// Family members and their allotment results: relations, consent wording, limits, statuses and the strict
// reading of what the server sends. Pure: no network, no storage, so it can be tested on its own.

export const MAX_FAMILY_PANS = 10;

/** Keep in step with private.pan_consent_version() in supabase/migrations/20261117000200_family_allotment_tracker.sql. */
export const PAN_CONSENT_VERSION = "2026-11-17";
/** The account owner ticks this for every family member. Change the version above whenever this wording changes. */
export const PAN_HOLDER_CONSENT_TEXT =
  "I confirm that this person has authorised me to use their PAN for checking IPO allotment status through the relevant registrar services.";
export const FAMILY_INTRO =
  "Save the PANs of family members who have allowed it, and check everyone's IPO allotment together. PANs are stored encrypted and only the last four characters are shown.";
export const SIGN_IN_REQUIRED_TEXT = "Create an account or sign in to save family PANs and check allotment. Anything you saved as a guest stays as it is.";

export const RELATIONS = [
  { key: "self", label: "Self" },
  { key: "father", label: "Father" },
  { key: "mother", label: "Mother" },
  { key: "brother", label: "Brother" },
  { key: "sister", label: "Sister" },
  { key: "spouse", label: "Spouse" },
  { key: "other", label: "Other" },
  { key: "custom", label: "Custom" },
] as const;
export type Relation = (typeof RELATIONS)[number]["key"];

export function isRelation(v: unknown): v is Relation {
  return typeof v === "string" && RELATIONS.some((r) => r.key === v);
}

/** "Father", or nothing for a member saved before relations existed and for the free-text kinds. */
export function relationLabel(relation: string | null | undefined): string | null {
  if (!isRelation(relation) || relation === "custom" || relation === "other") return relation === "other" ? "Other" : null;
  return RELATIONS.find((r) => r.key === relation)?.label ?? null;
}

/** The name suggested when a relation is picked and no name has been typed. Custom has none: the user types it. */
export function suggestedName(relation: Relation): string {
  return relation === "custom" || relation === "other" ? "" : RELATIONS.find((r) => r.key === relation)!.label;
}

/** A display name is required: 1 to 40 characters once trimmed. */
export function cleanName(input: string): string | null {
  const s = (input ?? "").replace(/\s+/g, " ").trim();
  return s.length >= 1 && s.length <= 40 ? s : null;
}

/** Whether another member may be added. An account already above the limit keeps everything; it just cannot add. */
export function canAddMember(count: number): boolean {
  return count < MAX_FAMILY_PANS;
}

export function memberCounter(count: number): string {
  return `${count} / ${MAX_FAMILY_PANS}`;
}

// ---------------------------------------------------------------------------------------------------------
// Statuses
// ---------------------------------------------------------------------------------------------------------
export type FamilyStatus = "allotted" | "partial" | "not_allotted" | "not_applied" | "pending" | "lookup_failed" | "manual";
export const FAMILY_STATUSES: FamilyStatus[] = ["allotted", "partial", "not_allotted", "not_applied", "pending", "lookup_failed", "manual"];

/** A saved application's status → what is shown. Older stored names are mapped; a failure is never "not allotted". */
export function familyStatus(stored: string | null | undefined): FamilyStatus {
  switch (stored) {
    case "allotted":
    case "partial":
    case "not_allotted":
    case "not_applied":
    case "manual":
    case "lookup_failed":
      return stored;
    case "error":
      return "lookup_failed";
    default:
      return "pending"; // pending, not_found, anything unknown
  }
}

export type StatusTone = "gain" | "warning" | "loss" | "neutral" | "brand";

export interface StatusLook {
  label: string;
  tone: StatusTone;
  icon: "checkmark-circle" | "pie-chart" | "close-circle" | "remove-circle-outline" | "time-outline" | "alert-circle-outline" | "open-outline";
}

const LOOKS: Record<FamilyStatus, StatusLook> = {
  allotted: { label: "Allotted", tone: "gain", icon: "checkmark-circle" },
  partial: { label: "Partly allotted", tone: "gain", icon: "pie-chart" },
  not_allotted: { label: "Not allotted", tone: "loss", icon: "close-circle" },
  not_applied: { label: "No application found", tone: "neutral", icon: "remove-circle-outline" },
  pending: { label: "Not available yet", tone: "neutral", icon: "time-outline" },
  lookup_failed: { label: "Could not check", tone: "warning", icon: "alert-circle-outline" },
  manual: { label: "Check on registrar's page", tone: "brand", icon: "open-outline" },
};

export function statusLook(status: FamilyStatus): StatusLook {
  return LOOKS[status];
}

/** "120 of 240 shares", "120 shares", or nothing. */
export function sharesLine(status: FamilyStatus, allotted: number | null | undefined, applied: number | null | undefined): string | null {
  if (status === "allotted" || status === "partial") {
    if (!allotted || allotted <= 0) return null;
    return applied && applied > allotted ? `${allotted} of ${applied} shares` : `${allotted} shares`;
  }
  if (status === "not_allotted") return applied && applied > 0 ? `0 of ${applied} shares` : null;
  return null;
}

/** Registrars the server may be able to check by itself. The server decides; this only shapes wording and buttons. */
const MAY_AUTO = new Set(["mufg", "linkintime", "bigshare", "kfintech"]);
export function mayAutoCheck(driver: string | null | undefined): boolean {
  return MAY_AUTO.has((driver ?? "").toLowerCase());
}

// ---------------------------------------------------------------------------------------------------------
// What the server sends back from a family check
// ---------------------------------------------------------------------------------------------------------
export interface FamilyResult {
  panId: string;
  applicationId: string | null;
  label: string;
  relation: string | null;
  panLast4: string;
  status: FamilyStatus;
  sharesAllotted: number | null;
  sharesApplied: number | null;
  message: string;
  lastCheckedAt: string | null;
  canRetry: boolean;
  retryAfterSeconds: number | null;
  manualUrl: string | null;
}

export interface FamilyCheck {
  ipo: { id: string; name: string; registrar: string | null; automatic: boolean; allotmentDate: string | null; manualUrl: string | null };
  results: FamilyResult[];
}

const str = (v: unknown, max = 300): string | null => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);
const count = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 1e9 ? v : null);
const httpUrl = (v: unknown): string | null => {
  const s = str(v, 500);
  return s && /^https:\/\/[^\s]+$/i.test(s) ? s : null;
};

/** Strict reading of the reply. A row that cannot be read is dropped; a reply that cannot be read at all gives null. */
export function parseFamilyCheck(raw: unknown): FamilyCheck | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.ok !== true || !Array.isArray(r.results) || !r.ipo || typeof r.ipo !== "object") return null;
  const i = r.ipo as Record<string, unknown>;
  const ipoId = str(i.id, 60);
  const ipoName = str(i.name);
  if (!ipoId || !ipoName) return null;
  const results: FamilyResult[] = [];
  for (const item of r.results.slice(0, MAX_FAMILY_PANS + 40)) {
    if (!item || typeof item !== "object") continue;
    const x = item as Record<string, unknown>;
    const panId = str(x.pan_id, 60);
    const label = str(x.label, 60);
    const last4 = str(x.pan_last4, 4);
    if (!panId || !label || !last4 || last4.length !== 4) continue;
    if (typeof x.status !== "string" || !(FAMILY_STATUSES as string[]).includes(x.status)) continue;
    const status = x.status as FamilyStatus;
    const retryAfter = count(x.retry_after_seconds);
    results.push({
      panId,
      applicationId: str(x.application_id, 60),
      label,
      relation: isRelation(x.relation) ? x.relation : null,
      panLast4: last4,
      status,
      sharesAllotted: count(x.shares_allotted),
      sharesApplied: count(x.shares_applied),
      message: str(x.message) ?? statusLook(status).label,
      lastCheckedAt: str(x.last_checked_at, 40),
      canRetry: x.can_retry === true,
      retryAfterSeconds: retryAfter && retryAfter > 0 ? retryAfter : null,
      manualUrl: httpUrl(x.manual_url),
    });
  }
  return {
    ipo: { id: ipoId, name: ipoName, registrar: str(i.registrar, 120), automatic: i.automatic === true, allotmentDate: str(i.allotment_date, 10), manualUrl: httpUrl(i.manual_url) },
    results,
  };
}

/** One line under the list of results: "2 allotted · 1 not allotted · 1 could not be checked". */
export function summaryLine(results: Pick<FamilyResult, "status">[]): string {
  const n = (s: FamilyStatus[]) => results.filter((r) => s.includes(r.status)).length;
  const parts: string[] = [];
  const won = n(["allotted", "partial"]);
  if (won) parts.push(`${won} allotted`);
  if (n(["not_allotted"])) parts.push(`${n(["not_allotted"])} not allotted`);
  if (n(["not_applied"])) parts.push(`${n(["not_applied"])} no application found`);
  if (n(["pending"])) parts.push(`${n(["pending"])} not available yet`);
  if (n(["lookup_failed"])) parts.push(`${n(["lookup_failed"])} could not be checked`);
  if (n(["manual"])) parts.push(`${n(["manual"])} to check on the registrar's page`);
  return parts.join(" · ");
}

// ---------------------------------------------------------------------------------------------------------
// Failures
// ---------------------------------------------------------------------------------------------------------
export type FamilyFailure = "sign_in" | "consent" | "limit" | "rate" | "invalid_pan" | "invalid_name" | "not_found" | "not_set_up" | "offline" | "failed";

export const FAILURE_TEXT: Record<FamilyFailure, string> = {
  sign_in: SIGN_IN_REQUIRED_TEXT,
  consent: "Please confirm that this person has allowed you to use their PAN.",
  limit: `You can save up to ${MAX_FAMILY_PANS} family members. Remove one to add another.`,
  rate: "Too many new PANs were added today. Please try again tomorrow.",
  invalid_pan: "That doesn't look like a valid PAN (for example ABCDE1234F).",
  invalid_name: "Give this person a name of up to 40 characters.",
  not_found: "That family member or IPO could not be found. Pull down to refresh and try again.",
  not_set_up: "Family allotment checks are being set up. Please try again shortly.",
  offline: "Couldn't reach the server. Check your connection and try again.",
  failed: "Something went wrong. Please try again.",
};

/** A database or function error → the kind of failure. Works from the error code words the server uses. */
export function classifyFamilyError(e: { message?: string | null; code?: string | null; status?: number | null } | null | undefined): FamilyFailure {
  const text = `${e?.code ?? ""} ${e?.message ?? ""}`;
  if (/SIGN_IN_REQUIRED|NOT_AUTHENTICATED/.test(text) || e?.status === 401 || e?.status === 403) return "sign_in";
  if (/CONSENT_REQUIRED/.test(text)) return "consent";
  if (/PAN_RATE_LIMIT/.test(text)) return "rate";
  if (/PAN_LIMIT/.test(text)) return "limit";
  if (/INVALID_PAN/.test(text)) return "invalid_pan";
  if (/INVALID_LABEL|INVALID_RELATION/.test(text)) return "invalid_name";
  if (/PAN_NOT_FOUND|IPO_NOT_FOUND/.test(text) || e?.status === 404) return "not_found";
  // the function or column is not on the server yet (the migration has not been applied)
  if (/PGRST202|PGRST204|42703|42883|PAN_KEY_MISSING/.test(text) || /could not find the function|column .* does not exist/i.test(text)) return "not_set_up";
  if (/network request failed|failed to fetch|timeout/i.test(text)) return "offline";
  return "failed";
}

/** Guests may look at the app; saving PANs and checking allotment needs a real account. */
export function isGuestUser(user: { is_anonymous?: boolean | null } | null | undefined): boolean {
  return !user || user.is_anonymous === true;
}
