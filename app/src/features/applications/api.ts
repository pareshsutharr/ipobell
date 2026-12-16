import { classifyFamilyError, type FamilyCheck, type FamilyFailure, type FamilyResult, FAILURE_TEXT, isRelation, legacyAutomatic, legacyResult, allotmentStage, parseFamilyCheck, type Relation } from "@/features/applications/family";
import type { Board, IpoStatus, Registrar } from "@/features/ipos/types";
import type { Translate } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";

/** A saved family member. The PAN itself never comes back: only its last four characters. */
export interface UserPan {
  id: string;
  label: string;
  pan_last4: string;
  created_at: string;
  /** Who this is. null on members saved before relations existed. */
  relation: Relation | null;
  /** The account owner confirmed the PAN holder's permission. false on members saved before this was asked. */
  holder_confirmed: boolean;
  consent_at: string | null;
}

export type ApplicationStatus = "pending" | "allotted" | "partial" | "not_allotted" | "not_applied" | "not_found" | "manual" | "error";

/** A failure with a message that can be shown as it is. */
export class FamilyError extends Error {
  kind: FamilyFailure;
  /** For "consent": the members whose permission is not on record yet. */
  panIds: string[];
  constructor(kind: FamilyFailure, panIds: string[] = []) {
    super(FAILURE_TEXT[kind]);
    this.name = "FamilyError";
    this.kind = kind;
    this.panIds = panIds;
  }
}

function toPan(row: Record<string, unknown>): UserPan {
  return {
    id: String(row.id),
    label: String(row.label ?? ""),
    pan_last4: String(row.pan_last4 ?? ""),
    created_at: String(row.created_at ?? ""),
    relation: isRelation(row.relation) ? row.relation : null,
    holder_confirmed: row.holder_confirmed === true,
    consent_at: typeof row.consent_at === "string" ? row.consent_at : null,
  };
}

export interface ApplicationIpo {
  id: string;
  slug: string;
  name: string;
  display_name: string | null;
  board: Board;
  sub_type: string | null;
  logo_url: string | null;
  status: IpoStatus;
  allotment_date: string | null;
  listing_date: string | null;
  issue_price: number | null;
  lot_size: number | null;
  registrar: Registrar | null;
}

export interface IpoApplication {
  id: string;
  user_id: string;
  ipo_id: string;
  pan_id: string;
  application_no: string | null;
  lots_applied: number | null;
  status: ApplicationStatus;
  shares_allotted: number | null;
  shares_applied: number | null;
  amount_refunded: number | null;
  category: string | null;
  registrar: string | null;
  check_count: number;
  last_checked_at: string | null;
  next_check_at: string | null;
  last_error: string | null;
  notified_at: string | null;
  created_at: string;
  ipo: ApplicationIpo | null;
}

export interface CheckNowResult {
  ok: boolean;
  status?: ApplicationStatus;
  shares_allotted?: number | null;
  shares_applied?: number | null;
  message?: string;
  manual_url?: string | null;
}

/** Registrars the server can query automatically; everything else is a manual link. */
export const AUTO_CHECK_DRIVERS = new Set(["mufg", "bigshare"]);

export function isAutoCheckable(registrar: Registrar | null | undefined): boolean {
  return Boolean(registrar?.driver && AUTO_CHECK_DRIVERS.has(registrar.driver));
}

export class PanLimitError extends Error {}
export class InvalidPanError extends Error {}

const APPLICATION_SELECT =
  "*, ipo:ipos(id,slug,name,display_name,board,sub_type,logo_url,status,allotment_date,listing_date,issue_price,lot_size,registrar)";

const PAN_COLUMNS = "id,label,relation,pan_last4,holder_confirmed,consent_at,created_at";

export async function fetchPans(): Promise<UserPan[]> {
  const first = await supabase.from("user_pans").select(PAN_COLUMNS).order("created_at", { ascending: true });
  if (!first.error) return ((first.data ?? []) as unknown as Record<string, unknown>[]).map(toPan);
  // A server that does not have the family columns yet: read the older set so the list still shows.
  if (classifyFamilyError(first.error) !== "not_set_up") throw first.error;
  const { data, error } = await supabase.from("user_pans").select("id,label,pan_last4,created_at").order("created_at", { ascending: true });
  if (error) throw error;
  return ((data ?? []) as unknown as Record<string, unknown>[]).map(toPan);
}

/** Save a family member. The server checks the PAN, the limit and the account; nothing is saved if any check fails. */
export async function addPan(input: { label: string; pan: string; relation: Relation; holderConfirmed: boolean }): Promise<UserPan> {
  if (!input.holderConfirmed) throw new FamilyError("consent");
  const { data, error } = await supabase.rpc("add_pan", { p_label: input.label, p_pan: input.pan, p_relation: input.relation, p_holder_confirmed: true });
  if (error) {
    const kind = classifyFamilyError(error);
    if (kind === "limit") throw new PanLimitError(FAILURE_TEXT.limit);
    if (kind === "invalid_pan") throw new InvalidPanError(FAILURE_TEXT.invalid_pan);
    throw new FamilyError(kind);
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new FamilyError("failed");
  return toPan(row as Record<string, unknown>);
}

/** Change a member's name and relation. The PAN cannot be edited: remove the member and add again. */
export async function updatePan(id: string, patch: { label: string; relation: Relation | null }): Promise<void> {
  const { error } = await supabase.from("user_pans").update({ label: patch.label, ...(patch.relation ? { relation: patch.relation } : {}) }).eq("id", id);
  if (!error) return;
  if (classifyFamilyError(error) === "not_set_up") {
    const again = await supabase.from("user_pans").update({ label: patch.label }).eq("id", id);
    if (!again.error) return;
    throw again.error;
  }
  throw error;
}

/** Record that these members allowed their PAN to be used (members saved before this was asked). */
export async function confirmPanConsent(ids: string[]): Promise<void> {
  const { error } = await supabase.rpc("confirm_pan_consent", { p_pan_ids: ids });
  if (error) throw new FamilyError(classifyFamilyError(error));
}

/**
 * Check allotment for several family members in one IPO. The server uses the saved PANs by their ids; a PAN is
 * never sent from the phone. Throws FamilyError; "consent" carries the members that still need confirming.
 */
export async function checkFamily(ipoId: string, panIds: string[], t?: Translate): Promise<FamilyCheck> {
  try {
    return await checkFamilyOnServer(ipoId, panIds, t);
  } catch (e) {
    // A server that does not have the family check yet: do the same thing with the older single checks.
    if (e instanceof FamilyError && e.kind === "not_set_up") return await checkFamilyOneByOne(ipoId, panIds, t);
    throw e;
  }
}

/**
 * The family check on a server that only has the older function: each member is tracked with add_application
 * and checked with the single-application check, one after another. Same rules as the server version: the
 * holder's permission must be on record, a PAN never leaves the phone (only ids do), and a failed lookup is
 * never reported as "not allotted".
 */
async function checkFamilyOneByOne(ipoId: string, panIds: string[], t?: Translate): Promise<FamilyCheck> {
  const ids = [...new Set(panIds)].slice(0, 10);
  const [pans, ipoRes] = await Promise.all([fetchPans(), supabase.from("ipos").select("id,name,status,allotment_date,registrar").eq("id", ipoId).maybeSingle()]);
  if (ipoRes.error) throw new FamilyError("offline");
  if (!ipoRes.data) throw new FamilyError("not_found");
  const members = ids.map((id) => pans.find((p) => p.id === id));
  if (members.some((m) => !m)) throw new FamilyError("not_found");
  const unconfirmed = (members as UserPan[]).filter((m) => !m.holder_confirmed).map((m) => m.id);
  if (unconfirmed.length) throw new FamilyError("consent", unconfirmed);

  const row = ipoRes.data as { id: string; name: string; status: string | null; allotment_date: string | null; registrar: Registrar | null };
  const driver = row.registrar?.driver ?? null;
  const ipo = { allotment_date: row.allotment_date, status: row.status, registrarName: row.registrar?.name ?? null, driver, manualUrl: row.registrar?.status_page ?? row.registrar?.website ?? null };
  const stage = allotmentStage(ipo);
  const results: FamilyResult[] = [];
  for (const pan of members as UserPan[]) {
    let application: IpoApplication | null = null;
    try {
      application = await addApplication(ipoId, pan.id);
    } catch (e) {
      const kind = classifyFamilyError(e as { message?: string; code?: string });
      if (kind === "sign_in") throw new FamilyError("sign_in");
      results.push(legacyResult({ pan, application: null, ipo, checked: null, t }));
      continue;
    }
    const final = application.status === "allotted" || application.status === "partial" || application.status === "not_allotted";
    const ask = !final && legacyAutomatic(driver) && (stage === "out" || stage === "today");
    const checked = ask ? await checkNow(application.id) : null;
    results.push(legacyResult({ pan, application, ipo, checked, t }));
  }
  return { ipo: { id: row.id, name: row.name, registrar: ipo.registrarName, automatic: legacyAutomatic(driver), allotmentDate: row.allotment_date, manualUrl: ipo.manualUrl }, results };
}

async function checkFamilyOnServer(ipoId: string, panIds: string[], t?: Translate): Promise<FamilyCheck> {
  let data: unknown;
  try {
    const res = await supabase.functions.invoke("check-allotments", { method: "POST", body: { ipo_id: ipoId, pan_ids: panIds } });
    if (res.error) {
      // supabase-js puts the HTTP response of a failed function call on error.context
      const response = (res.error as { context?: unknown }).context;
      if (response && typeof (response as Response).status === "number") {
        const r = response as Response;
        const body = (await r.json().catch(() => null)) as { error?: string; details?: { code?: string; pan_ids?: unknown } } | null;
        const kind = classifyFamilyError({ status: r.status, code: body?.details?.code ?? null, message: null });
        // an older server answers this request with "application_id is required": the feature is not there yet
        if (r.status === 400 && body?.details?.code !== "INVALID_REQUEST") throw new FamilyError("not_set_up");
        const ids = Array.isArray(body?.details?.pan_ids) ? (body?.details?.pan_ids as unknown[]).filter((x): x is string => typeof x === "string") : [];
        throw new FamilyError(kind, ids);
      }
      throw new FamilyError("offline");
    }
    data = res.data;
  } catch (e) {
    if (e instanceof FamilyError) throw e;
    throw new FamilyError("offline");
  }
  const parsed = parseFamilyCheck(data, t);
  if (!parsed) throw new FamilyError("failed");
  return parsed;
}

export async function renamePan(id: string, label: string): Promise<void> {
  const { error } = await supabase.from("user_pans").update({ label }).eq("id", id);
  if (error) throw error;
}

export async function deletePan(id: string): Promise<void> {
  const { error } = await supabase.from("user_pans").delete().eq("id", id);
  if (error) throw error;
}

export async function revealPan(id: string): Promise<string> {
  const { data, error } = await supabase.rpc("reveal_pan", { p_pan_id: id });
  if (error) throw error;
  if (!data) throw new Error("PAN not found");
  return data as string;
}

export async function fetchApplications(): Promise<IpoApplication[]> {
  const { data, error } = await supabase.from("ipo_applications").select(APPLICATION_SELECT).order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as IpoApplication[];
}

export async function addApplication(ipoId: string, panId: string, applicationNo?: string | null, lots?: number | null): Promise<IpoApplication> {
  const { data, error } = await supabase.rpc("add_application", {
    p_ipo_id: ipoId,
    p_pan_id: panId,
    p_application_no: applicationNo ?? null,
    p_lots: lots ?? null,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return row as IpoApplication;
}

export async function deleteApplication(id: string): Promise<void> {
  const { error } = await supabase.from("ipo_applications").delete().eq("id", id);
  if (error) throw error;
}

/** Ask the server to check one application right now. Never throws for soft failures. */
export async function checkNow(applicationId: string): Promise<CheckNowResult> {
  try {
    const { data, error } = await supabase.functions.invoke("check-allotments", { method: "POST", body: { application_id: applicationId } });
    if (error) return { ok: false, message: error.message || "Check failed. Try again in a minute." };
    const r = (data ?? {}) as CheckNowResult;
    return { ok: Boolean(r.ok), status: r.status, shares_allotted: r.shares_allotted ?? null, shares_applied: (r as { shares_applied?: number | null }).shares_applied ?? null, message: r.message, manual_url: r.manual_url ?? null };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Check failed. Try again in a minute." };
  }
}

/** Save the outcome of an assisted (in-app WebView) registrar check. */
export async function recordManualResult(params: { applicationId: string; status: "allotted" | "partial" | "not_allotted" | "not_found"; shares?: number | null; note?: string | null }): Promise<void> {
  const { error } = await supabase.rpc("record_manual_result", {
    p_application_id: params.applicationId,
    p_status: params.status,
    p_shares: params.shares ?? null,
    p_note: params.note ?? null,
  });
  if (error) throw error;
}
