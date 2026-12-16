// Family members and their allotment results: relations, consent wording, limits, statuses and the strict
// reading of what the server sends. Pure: no network, no storage, so it can be tested on its own.
// Wording comes from the "allotment." keys; functions that make text take a `t` and fall back to English.
import type { Translate, TranslationKey } from "@/lib/i18n";
import { en } from "@/lib/i18n/en";

/** English wording, for callers that are not given the reader's language (and for tests). */
export const englishT: Translate = (key, vars) => en[key].replace(/\{(\w+)\}/g, (whole: string, name: string) => (vars && name in vars ? String(vars[name]) : whole));

export const MAX_FAMILY_PANS = 10;

/** Keep in step with private.pan_consent_version() in supabase/migrations/20261117000200_family_allotment_tracker.sql. */
export const PAN_CONSENT_VERSION = "2026-11-17";
/** The account owner ticks this for every family member. Change the version above whenever this wording changes.
 *  Shown on screen as t("allotment.consent.holder"), whose English must stay word for word the same as this. */
export const PAN_HOLDER_CONSENT_TEXT =
  "I confirm that this person has authorised me to use their PAN for checking IPO allotment status through the relevant registrar services.";
export const FAMILY_INTRO =
  "Save the PANs of family members who have allowed it, and check everyone's IPO allotment together. PANs are stored encrypted and only the last four characters are shown.";
export const SIGN_IN_REQUIRED_TEXT = "Create an account or sign in to save family PANs and check allotment. Anything you saved as a guest stays as it is.";

/** `key` is what is stored; `label` is the English wording and `labelKey` the wording shown in the reader's language. */
export const RELATIONS = [
  { key: "self", label: "Self", labelKey: "allotment.relation.self" },
  { key: "father", label: "Father", labelKey: "allotment.relation.father" },
  { key: "mother", label: "Mother", labelKey: "allotment.relation.mother" },
  { key: "brother", label: "Brother", labelKey: "allotment.relation.brother" },
  { key: "sister", label: "Sister", labelKey: "allotment.relation.sister" },
  { key: "spouse", label: "Spouse", labelKey: "allotment.relation.spouse" },
  { key: "other", label: "Other", labelKey: "allotment.relation.other" },
  { key: "custom", label: "Custom", labelKey: "allotment.relation.custom" },
] as const satisfies readonly { key: string; label: string; labelKey: TranslationKey }[];
export type Relation = (typeof RELATIONS)[number]["key"];

export function isRelation(v: unknown): v is Relation {
  return typeof v === "string" && RELATIONS.some((r) => r.key === v);
}

/** "Father", or nothing for a member saved before relations existed and for the free-text kinds. */
export function relationLabel(relation: string | null | undefined, t: Translate = englishT): string | null {
  if (!isRelation(relation) || relation === "custom" || relation === "other") return relation === "other" ? t("allotment.relation.other") : null;
  const r = RELATIONS.find((x) => x.key === relation);
  return r ? t(r.labelKey) : null;
}

/** The name suggested when a relation is picked and no name has been typed. Custom has none: the user types it. */
export function suggestedName(relation: Relation, t: Translate = englishT): string {
  return relation === "custom" || relation === "other" ? "" : t(RELATIONS.find((r) => r.key === relation)!.labelKey);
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

const LOOKS: Record<FamilyStatus, Omit<StatusLook, "label"> & { labelKey: TranslationKey }> = {
  allotted: { labelKey: "allotment.status.allotted", tone: "gain", icon: "checkmark-circle" },
  partial: { labelKey: "allotment.status.partial", tone: "gain", icon: "pie-chart" },
  not_allotted: { labelKey: "allotment.status.notAllotted", tone: "loss", icon: "close-circle" },
  not_applied: { labelKey: "allotment.status.notApplied", tone: "neutral", icon: "remove-circle-outline" },
  pending: { labelKey: "allotment.status.pending", tone: "neutral", icon: "time-outline" },
  lookup_failed: { labelKey: "allotment.status.lookupFailed", tone: "warning", icon: "alert-circle-outline" },
  manual: { labelKey: "allotment.status.manual", tone: "brand", icon: "open-outline" },
};

export function statusLook(status: FamilyStatus, t: Translate = englishT): StatusLook {
  const { labelKey, tone, icon } = LOOKS[status];
  return { label: t(labelKey), tone, icon };
}

/** "120 of 240 shares", "120 shares", or nothing. */
export function sharesLine(status: FamilyStatus, allotted: number | null | undefined, applied: number | null | undefined, t: Translate = englishT): string | null {
  if (status === "allotted" || status === "partial") {
    if (!allotted || allotted <= 0) return null;
    return applied && applied > allotted ? t("allotment.shares.ofApplied", { allotted, applied }) : t("allotment.shares.count", { n: allotted });
  }
  if (status === "not_allotted") return applied && applied > 0 ? t("allotment.shares.ofApplied", { allotted: 0, applied }) : null;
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
export function parseFamilyCheck(raw: unknown, t: Translate = englishT): FamilyCheck | null {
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
      message: str(x.message) ?? statusLook(status, t).label,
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
export function summaryLine(results: Pick<FamilyResult, "status">[], t: Translate = englishT): string {
  const n = (s: FamilyStatus[]) => results.filter((r) => s.includes(r.status)).length;
  const parts: string[] = [];
  const won = n(["allotted", "partial"]);
  if (won) parts.push(t("allotment.summary.allotted", { n: won }));
  if (n(["not_allotted"])) parts.push(t("allotment.summary.notAllotted", { n: n(["not_allotted"]) }));
  if (n(["not_applied"])) parts.push(t("allotment.summary.notApplied", { n: n(["not_applied"]) }));
  if (n(["pending"])) parts.push(t("allotment.summary.pending", { n: n(["pending"]) }));
  if (n(["lookup_failed"])) parts.push(t("allotment.summary.lookupFailed", { n: n(["lookup_failed"]) }));
  if (n(["manual"])) parts.push(t("allotment.summary.manual", { n: n(["manual"]) }));
  return parts.join(" · ");
}

/**
 * The sentence under one person's result, in the reader's language. Same wording as the server's messageFor()
 * (supabase/functions/_shared/allotment.ts), so the server's English message can be shown in another language.
 */
export function resultMessage(r: Pick<FamilyResult, "status" | "sharesAllotted" | "retryAfterSeconds">, ipo: { registrarName: string | null; allotmentDate: string | null }, t: Translate = englishT): string {
  switch (r.status) {
    case "allotted":
      return r.sharesAllotted ? t("allotment.msg.sharesAllotted", { n: r.sharesAllotted }) : t("allotment.status.allotted");
    case "partial":
      return r.sharesAllotted ? t("allotment.msg.partlyShares", { n: r.sharesAllotted }) : t("allotment.status.partial");
    case "not_allotted":
      return t("allotment.status.notAllotted");
    case "not_applied":
      return t("allotment.msg.noAppForPan");
    case "manual":
      return ipo.registrarName != null ? t("allotment.msg.manualNamed", { registrar: ipo.registrarName }) : t("allotment.msg.manualThis");
    case "lookup_failed":
      return r.retryAfterSeconds ? t("allotment.msg.retryIn", { n: r.retryAfterSeconds }) : t("allotment.msg.failedNow");
    default: {
      const stage = allotmentStage({ allotment_date: ipo.allotmentDate });
      return (stage === "later" || stage === "unknown") && ipo.allotmentDate ? t("allotment.msg.expectedOn", { date: ipo.allotmentDate }) : t("allotment.msg.notYet");
    }
  }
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

const FAILURE_KEY: Record<FamilyFailure, TranslationKey> = {
  sign_in: "allotment.signIn.text",
  consent: "allotment.fail.consent",
  limit: "allotment.fail.limit",
  rate: "allotment.fail.rate",
  invalid_pan: "allotment.fail.invalidPan",
  invalid_name: "allotment.fail.invalidName",
  not_found: "allotment.fail.notFound",
  not_set_up: "allotment.fail.notSetUp",
  offline: "allotment.fail.offline",
  failed: "allotment.fail.failed",
};

/** FAILURE_TEXT in the reader's language. */
export function failureText(kind: FamilyFailure, t: Translate = englishT): string {
  return t(FAILURE_KEY[kind], { max: MAX_FAMILY_PANS });
}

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

// ---------------------------------------------------------------------------------------------------------
// Which IPOs can be checked now
// ---------------------------------------------------------------------------------------------------------
/** Today's date in India, yyyy-mm-dd. */
export function todayIst(now: Date = new Date()): string {
  return new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
}

export type AllotmentStage = "out" | "today" | "later" | "unknown";

/**
 * Where an IPO stands for allotment checking:
 *   out      the allotment date has passed (or it is already listed): results can be checked
 *   today    allotment is expected today: results appear during the day
 *   later    the allotment date is still ahead: members can only be tracked for later
 *   unknown  no date announced yet
 */
export function allotmentStage(ipo: { allotment_date?: string | null; status?: string | null }, today: string = todayIst()): AllotmentStage {
  if (ipo.status === "listed") return "out";
  const d = ipo.allotment_date;
  if (!d || !/^\d{4}-\d{2}-\d{2}/.test(d)) return "unknown";
  const day = d.slice(0, 10);
  return day < today ? "out" : day === today ? "today" : "later";
}

/** Split the IPOs a user can pick into "check now" (newest allotment first) and "not out yet" (soonest first). */
export function splitByStage<T extends { id: string; allotment_date?: string | null; status?: string | null }>(ipos: T[], today: string = todayIst()): { ready: T[]; later: T[] } {
  const seen = new Set<string>();
  const ready: T[] = [];
  const later: T[] = [];
  for (const i of ipos) {
    if (seen.has(i.id)) continue;
    seen.add(i.id);
    const stage = allotmentStage(i, today);
    (stage === "out" || stage === "today" ? ready : later).push(i);
  }
  const key = (i: T) => i.allotment_date ?? "";
  ready.sort((a, b) => key(b).localeCompare(key(a)));
  later.sort((a, b) => (key(a) || "9999").localeCompare(key(b) || "9999"));
  return { ready, later };
}

// ---------------------------------------------------------------------------------------------------------
// The allotment dashboard
// ---------------------------------------------------------------------------------------------------------
export type Bucket = "allotted" | "not_allotted" | "in_progress" | "no_application";
export const BUCKET_LABEL: Record<Bucket, string> = { allotted: "Allotted", not_allotted: "Not allotted", in_progress: "In progress", no_application: "No application" };
export const BUCKET_LABEL_KEY: Record<Bucket, TranslationKey> = { allotted: "allotment.status.allotted", not_allotted: "allotment.status.notAllotted", in_progress: "allotment.bucket.inProgress", no_application: "allotment.bucket.noApplication" };

/** Which group of the dashboard a result belongs to. "In progress" = waiting, to be checked on the registrar's page, or to retry. */
export function bucketOf(stored: string | null | undefined): Bucket {
  const s = familyStatus(stored);
  if (s === "allotted" || s === "partial") return "allotted";
  if (s === "not_allotted") return "not_allotted";
  if (s === "not_applied") return "no_application";
  return "in_progress";
}

export interface DashboardStats {
  members: number;
  /** Applications tracked: one per family member and IPO. */
  applied: number;
  ipos: number;
  allotted: number;
  notAllotted: number;
  inProgress: number;
  noApplication: number;
  /** Shares allotted across everyone. */
  sharesAllotted: number;
}

export function dashboardStats(apps: { status: string; ipo_id: string; shares_allotted?: number | null }[], members: number): DashboardStats {
  const out: DashboardStats = { members, applied: apps.length, ipos: new Set(apps.map((a) => a.ipo_id)).size, allotted: 0, notAllotted: 0, inProgress: 0, noApplication: 0, sharesAllotted: 0 };
  for (const a of apps) {
    const b = bucketOf(a.status);
    if (b === "allotted") {
      out.allotted++;
      if (typeof a.shares_allotted === "number" && a.shares_allotted > 0) out.sharesAllotted += a.shares_allotted;
    } else if (b === "not_allotted") out.notAllotted++;
    else if (b === "no_application") out.noApplication++;
    else out.inProgress++;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Servers that do not have the family check yet
// ---------------------------------------------------------------------------------------------------------
/** Registrars the older server function checks by itself. */
const LEGACY_AUTO = new Set(["mufg", "linkintime", "bigshare"]);
export function legacyAutomatic(driver: string | null | undefined): boolean {
  return LEGACY_AUTO.has((driver ?? "").toLowerCase());
}

/**
 * One person's result built from the older single-application check, in the same shape as the family check.
 * `checked` is what the older function answered, or null when it was not asked (final result, not out yet,
 * or a registrar it cannot check).
 */
export function legacyResult(input: {
  pan: { id: string; label: string; relation: string | null; pan_last4: string };
  application: { id: string; status: string; shares_allotted: number | null; shares_applied: number | null; last_checked_at: string | null } | null;
  ipo: { allotment_date: string | null; status?: string | null; registrarName: string | null; driver: string | null; manualUrl: string | null };
  checked: { ok: boolean; status?: string | null; shares_allotted?: number | null; shares_applied?: number | null; message?: string | null } | null;
  today?: string;
  nowIso?: string;
  /** The reader's language for the messages; English when not given. */
  t?: Translate;
}): FamilyResult {
  const { pan, application, ipo, checked } = input;
  const t = input.t ?? englishT;
  const stage = allotmentStage(ipo, input.today);
  const automatic = legacyAutomatic(ipo.driver);
  const base = { panId: pan.id, applicationId: application?.id ?? null, label: pan.label, relation: isRelation(pan.relation) ? pan.relation : null, panLast4: pan.pan_last4, manualUrl: httpUrl(ipo.manualUrl), retryAfterSeconds: null };
  const make = (status: FamilyStatus, shares: number | null, applied: number | null, lastCheckedAt: string | null, message?: string): FamilyResult => ({
    ...base,
    status,
    sharesAllotted: status === "allotted" || status === "partial" ? shares : status === "not_allotted" ? 0 : null,
    sharesApplied: status === "allotted" || status === "partial" || status === "not_allotted" ? applied : null,
    message: message ?? legacyMessage(status, ipo.registrarName, shares, t),
    lastCheckedAt,
    canRetry: automatic && (stage === "out" || stage === "today") && status !== "allotted" && status !== "partial" && status !== "not_allotted",
  });
  if (!application) return make("lookup_failed", null, null, null);
  const saved = familyStatus(application.status);
  if (saved === "allotted" || saved === "partial" || saved === "not_allotted") return make(saved, application.shares_allotted, application.shares_applied, application.last_checked_at);
  if (!automatic) return make("manual", null, null, application.last_checked_at);
  if (stage === "later" || stage === "unknown") return make("pending", null, null, application.last_checked_at, ipo.allotment_date ? t("allotment.msg.expectedOn", { date: ipo.allotment_date }) : t("allotment.msg.notAnnounced"));
  if (!checked) return make(saved, null, null, application.last_checked_at);
  const now = input.nowIso ?? new Date().toISOString();
  if (checked.status === "allotted") {
    const got = count(checked.shares_allotted);
    const applied = count(checked.shares_applied);
    return make(got !== null && applied !== null && applied > got && got > 0 ? "partial" : "allotted", got, applied, now);
  }
  if (checked.status === "not_allotted") return make("not_allotted", 0, count(checked.shares_applied), now);
  if (checked.status === "manual") return make("manual", null, null, now);
  if (checked.status === "not_found") {
    // The older function says "not found" both when the IPO is not on the registrar's list yet and when the
    // registrar has no application for this PAN; its message tells the two apart. Once the allotment date has
    // passed, "no application found" is the answer. On allotment day itself the data may still be loading.
    if (stage === "out" && /no application found/i.test(checked.message ?? "")) return make("not_applied", null, null, now);
    return make("pending", null, null, now, t("allotment.msg.noRecordYet"));
  }
  return make("lookup_failed", null, null, now);
}

function legacyMessage(status: FamilyStatus, registrarName: string | null, shares: number | null, t: Translate): string {
  switch (status) {
    case "allotted":
      return shares ? t("allotment.msg.sharesAllotted", { n: shares }) : t("allotment.status.allotted");
    case "partial":
      return shares ? t("allotment.msg.partlyShares", { n: shares }) : t("allotment.status.partial");
    case "not_allotted":
      return t("allotment.status.notAllotted");
    case "not_applied":
      return t("allotment.msg.noAppForPan");
    case "manual":
      return registrarName != null ? t("allotment.msg.manualNamed", { registrar: registrarName }) : t("allotment.msg.manualThis");
    case "lookup_failed":
      return t("allotment.msg.failedNow");
    default:
      return t("allotment.msg.notYet");
  }
}

