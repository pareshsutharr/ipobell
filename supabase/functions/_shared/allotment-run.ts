// The allotment checker's steps, written against a small set of operations (`Deps`) instead of the database and
// the network directly. check-allotments/index.ts supplies the real operations; the tests supply made-up ones.
import { CHECK_BUDGET_MS, MAX_TURN_WAIT_MS, messageFor, outcomeOf, pushText, savedDecision, storedNote, userStatus, type StoredStatus, type UserStatus } from "./allotment.ts";
import { type AllotmentResult, AUTO_DRIVERS, type CheckOptions, type Issue, manualUrlFor, type RegistrarInfo, SWITCHED_DRIVERS } from "./registrars.ts";

export interface DueRow {
  application_id: string;
  user_id: string;
  ipo_id: string;
  slug: string;
  ipo_name: string;
  registrar: RegistrarInfo | null;
  allotment_date: string | null;
  listing_date: string | null;
  pan: string;
  application_no: string | null;
  status: string;
  check_count: number;
  registrar_driver: string | null;
}

export interface Gate {
  enabled: boolean;
  waitMs: number;
  blockedUntil: string | null;
}

export interface PanRow {
  id: string;
  label: string;
  relation: string | null;
  pan_last4: string;
  holder_confirmed: boolean;
}

export interface IpoRow {
  id: string;
  slug: string;
  name: string;
  registrar: RegistrarInfo | null;
  allotment_date: string | null;
  listing_date: string | null;
}

export interface AppRow {
  id: string;
  status: string;
  shares_allotted: number | null;
  shares_applied: number | null;
  last_checked_at: string | null;
  application_no: string | null;
  check_count: number;
}

export interface PushItem {
  userId: string;
  ipoId: string;
  slug: string;
  name: string;
  dedupeKey: string;
  title: string;
  body: string;
  data: Record<string, string>;
}

export interface Deps {
  now(): number;
  /** Today's date in India, yyyy-mm-dd. */
  today(): string;
  sleep(ms: number): Promise<unknown>;
  /** Mark one application as being looked up. False = a lookup is already running for it. */
  claim(applicationId: string): Promise<boolean>;
  /** Take a turn at a registrar (spacing, pause after failures, on/off switch). */
  takeTurn(driver: string): Promise<Gate>;
  isSwitchedOn(driver: string): Promise<boolean>;
  report(driver: string, ok: boolean): Promise<void>;
  knownIssue(ipoId: string, driver: string): Promise<Issue | null>;
  rememberIssue(ipoId: string, driver: string, issue: Issue): Promise<void>;
  /** Ask the registrar. The only step that sees a PAN leave the server. */
  lookup(driver: string, ipoName: string, pan: string, reg: RegistrarInfo | null, opts?: CheckOptions): Promise<AllotmentResult>;
  updateApplication(applicationId: string, patch: Record<string, unknown>): Promise<void>;
  /** The family member's name for a push (no part of the PAN). */
  panLabel(applicationId: string): Promise<string | null>;
  /** Send a push if the user's settings allow it and it was not sent before. True = delivered. */
  push(item: PushItem): Promise<boolean>;
  /** The caller's own saved PANs among these ids. null = could not be read. */
  ownPans(userId: string, ids: string[]): Promise<PanRow[] | null>;
  /** undefined = could not be read; null = no such IPO. */
  ipo(id: string): Promise<IpoRow | null | undefined>;
  ensureApplication(userId: string, ipoId: string, panId: string): Promise<AppRow | null>;
  decryptPan(applicationId: string): Promise<string | null>;
}

/** What happened to one application in this run. `stored` is null when nothing was written (skipped). */
export interface Processed {
  stored: StoredStatus | null;
  result: AllotmentResult | null;
  pushed: boolean;
  /** Set when the lookup did not run: the registrar is paused or busy, or another lookup is in progress. */
  skipped?: "early" | "paused" | "busy" | "in_progress";
  retryAfterSeconds?: number;
}

const capableOf = (driver: string) => AUTO_DRIVERS.has(driver) || SWITCHED_DRIVERS.has(driver);

// ---------------------------------------------------------------------------------------------------------
// One application: take a turn at the registrar, look up, store, push
// ---------------------------------------------------------------------------------------------------------
export async function processRow(deps: Deps, row: DueRow, opts: { manualCheck?: boolean; push: boolean }): Promise<Processed> {
  const today = deps.today();
  const nowMs = deps.now();
  const beforeAllotment = row.allotment_date ? today < row.allotment_date : false;

  if (beforeAllotment && !opts.manualCheck) {
    // the scheduled run came early (clock drift): just move the check forward
    await deps.updateApplication(row.application_id, { next_check_at: `${row.allotment_date}T04:30:00Z` });
    return { stored: null, result: null, pushed: false, skipped: "early" };
  }

  const driver = (row.registrar_driver ?? "").toLowerCase();
  const capable = capableOf(driver);

  // One lookup at a time for this person and IPO (the scheduled run and a check by hand can meet).
  if (capable && !(await deps.claim(row.application_id))) return { stored: null, result: null, pushed: false, skipped: "in_progress", retryAfterSeconds: 30 };

  let result: AllotmentResult;
  if (!capable) {
    result = await deps.lookup(driver, row.ipo_name, row.pan, row.registrar); // "manual": no request is made
  } else {
    const gate = await deps.takeTurn(driver);
    if (!gate.enabled) {
      // switched off for this registrar: exactly the manual behaviour, no request
      result = await deps.lookup("", row.ipo_name, row.pan, row.registrar);
    } else if (gate.blockedUntil || gate.waitMs > MAX_TURN_WAIT_MS) {
      // paused after repeated failures, or too many lookups queued: do not add to the load
      const until = gate.blockedUntil ?? new Date(nowMs + 60_000).toISOString();
      await deps.updateApplication(row.application_id, { check_lock_until: null, ...(opts.manualCheck ? {} : { next_check_at: until }) });
      return { stored: null, result: null, pushed: false, skipped: gate.blockedUntil ? "paused" : "busy", retryAfterSeconds: Math.max(5, Math.ceil((Date.parse(until) - nowMs) / 1000)) };
    } else {
      if (gate.waitMs > 0) await deps.sleep(gate.waitMs);
      const known = await deps.knownIssue(row.ipo_id, driver);
      result = await deps.lookup(driver, row.ipo_name, row.pan, row.registrar, { issue: known, switchedOn: true });
      if (result.issue && !known) await deps.rememberIssue(row.ipo_id, driver, result.issue);
      if (result.status === "error") await deps.report(driver, false);
      else if (result.status === "allotted" || result.status === "not_allotted" || result.status === "not_applied") await deps.report(driver, true);
    }
  }

  const outcome = outcomeOf(result, { allotmentDate: row.allotment_date, todayIst: today, nowMs });
  const nowIso = new Date(nowMs).toISOString();
  const patch: Record<string, unknown> = {
    status: outcome.status,
    check_count: row.check_count + 1,
    last_checked_at: nowIso,
    last_error: outcome.status === "error" ? result.message : null,
    registrar: row.registrar_driver,
    // Only a short note is kept. The registrar's reply itself is not stored.
    result_raw: outcome.status === "manual" ? null : storedNote(result, driver || null),
    next_check_at: outcome.nextCheckAt,
    check_lock_until: null,
  };
  if (outcome.status === "allotted" || outcome.status === "partial" || outcome.status === "not_allotted") {
    Object.assign(patch, {
      shares_allotted: result.sharesAllotted,
      shares_applied: result.sharesApplied,
      amount_refunded: result.amountRefunded,
      category: result.category,
      application_no: result.applicationNo ?? row.application_no,
    });
  }
  await deps.updateApplication(row.application_id, patch);

  let pushed = false;
  // "Manual" is nudged once by the scheduled run only (as before); a check started by hand never nudges.
  const kind = outcome.push === "manual" && opts.manualCheck ? null : outcome.push;
  if (opts.push && kind) {
    const text = pushText(kind, {
      applicationId: row.application_id,
      ipoName: row.ipo_name,
      label: await deps.panLabel(row.application_id),
      status: outcome.status,
      sharesAllotted: result.sharesAllotted,
      sharesApplied: result.sharesApplied,
      registrarName: row.registrar?.name ?? null,
    });
    pushed = await deps.push({
      userId: row.user_id,
      ipoId: row.ipo_id,
      slug: row.slug,
      name: row.ipo_name,
      dedupeKey: text.dedupeKey,
      title: text.title,
      body: text.body,
      data: kind === "manual" ? { application_id: row.application_id, manual_url: result.manualUrl ?? "" } : { application_id: row.application_id, result: outcome.status },
    });
    if (pushed && kind !== "manual") await deps.updateApplication(row.application_id, { notified_at: nowIso });
  }
  return { stored: outcome.status, result, pushed };
}

// ---------------------------------------------------------------------------------------------------------
// Family check: one IPO, several of the caller's saved family members, one result each
// ---------------------------------------------------------------------------------------------------------
export interface FamilyResult {
  pan_id: string;
  application_id: string | null;
  label: string;
  relation: string | null;
  pan_last4: string;
  status: UserStatus;
  shares_allotted: number | null;
  shares_applied: number | null;
  message: string;
  last_checked_at: string | null;
  can_retry: boolean;
  retry_after_seconds: number | null;
  manual_url: string | null;
}

export interface Reply {
  status: number;
  body: Record<string, unknown>;
}

const fail = (status: number, message: string, details: Record<string, unknown>): Reply => ({ status, body: { ok: false, error: message, details } });

export async function familyCheck(deps: Deps, userId: string, ipoId: string, panIds: string[]): Promise<Reply> {
  const started = deps.now();

  // Every selected person must be the caller's own. One answer for "not yours" and "does not exist".
  const pans = await deps.ownPans(userId, panIds);
  if (pans === null) return fail(500, "Could not read your family members", { code: "SERVER_ERROR" });
  const byId = new Map(pans.map((p) => [p.id.toLowerCase(), p]));
  if (panIds.some((id) => !byId.has(id))) return fail(404, "One of the selected family members was not found.", { code: "PAN_NOT_FOUND" });

  // The holder's permission must be on record before a PAN is used for a new check. It is never assumed.
  const unconfirmed = panIds.filter((id) => !byId.get(id)!.holder_confirmed);
  if (unconfirmed.length) return fail(409, "Please confirm that each person has allowed their PAN to be used.", { code: "CONSENT_REQUIRED", pan_ids: unconfirmed });

  // The IPO, its registrar and its dates come from our own records, never from the request.
  const ipo = await deps.ipo(ipoId);
  if (ipo === undefined) return fail(500, "Could not read the IPO", { code: "SERVER_ERROR" });
  if (ipo === null) return fail(404, "IPO not found", { code: "IPO_NOT_FOUND" });
  const registrar = ipo.registrar ?? null;
  const driver = (registrar?.driver ?? "").toLowerCase();
  const automatic = capableOf(driver) ? await deps.isSwitchedOn(driver) : false;
  const beforeAllotment = ipo.allotment_date ? deps.today() < ipo.allotment_date : false;
  const manualUrl = manualUrlFor(registrar);
  const isFinal = (s: string) => s === "allotted" || s === "partial" || s === "not_allotted";

  const results: FamilyResult[] = [];
  // One person after another, never in parallel. A failure for one does not stop the others.
  for (const panId of panIds) {
    const p = byId.get(panId)!;
    const view = (applicationId: string | null, stored: string, o: { shares?: number | null; applied?: number | null; lastChecked?: string | null; retryAfter?: number; failed?: boolean }): FamilyResult => {
      const status: UserStatus = o.failed ? "lookup_failed" : userStatus(stored);
      const won = status === "allotted" || status === "partial";
      return {
        pan_id: p.id,
        application_id: applicationId,
        label: p.label,
        relation: p.relation,
        pan_last4: p.pan_last4,
        status,
        shares_allotted: won ? o.shares ?? null : status === "not_allotted" ? 0 : null,
        shares_applied: won || status === "not_allotted" ? o.applied ?? null : null,
        message: messageFor(status, { registrarName: registrar?.name ?? null, allotmentDate: ipo.allotment_date, sharesAllotted: o.shares ?? null, beforeAllotment, retryAfterSeconds: o.retryAfter }),
        last_checked_at: o.lastChecked ?? null,
        can_retry: automatic && !beforeAllotment && !isFinal(status) && status !== "manual",
        retry_after_seconds: o.retryAfter ?? null,
        manual_url: manualUrl,
      };
    };
    try {
      const app = await deps.ensureApplication(userId, ipoId, panId);
      if (!app) {
        results.push(view(null, "error", { failed: true }));
        continue;
      }
      const saved = { shares: app.shares_allotted, applied: app.shares_applied, lastChecked: app.last_checked_at };

      // A final result is shown as saved, whatever the registrar's switch says now.
      if (isFinal(app.status)) {
        results.push(view(app.id, app.status, saved));
        continue;
      }
      // A registrar that is not automatic is always "check on its own page".
      if (!automatic) {
        results.push(view(app.id, "manual", saved));
        continue;
      }
      // Before allotment day there is nothing to ask the registrar: the application is tracked and checked later.
      if (beforeAllotment) {
        results.push(view(app.id, "pending", saved));
        continue;
      }
      const decision = savedDecision({ status: app.status, last_checked_at: app.last_checked_at }, automatic, deps.now());
      if (!decision.lookup) {
        results.push(view(app.id, app.status, { ...saved, retryAfter: decision.retryAfterSeconds }));
        continue;
      }
      if (deps.now() - started > CHECK_BUDGET_MS) {
        results.push(view(app.id, app.status, { ...saved, failed: true }));
        continue;
      }
      const pan = await deps.decryptPan(app.id);
      if (!pan) {
        results.push(view(app.id, app.status, { ...saved, failed: true }));
        continue;
      }
      const row: DueRow = {
        application_id: app.id,
        user_id: userId,
        ipo_id: ipoId,
        slug: ipo.slug,
        ipo_name: ipo.name,
        registrar,
        allotment_date: ipo.allotment_date,
        listing_date: ipo.listing_date,
        pan,
        application_no: app.application_no,
        status: app.status,
        check_count: app.check_count,
        registrar_driver: registrar?.driver ?? null,
      };
      // The person is looking at the screen, so no push is sent for a result of a check they started themselves.
      const r = await processRow(deps, row, { manualCheck: true, push: false });
      if (r.stored === null) {
        // another lookup for this person is running: show what is saved; otherwise the registrar could not be asked
        results.push(view(app.id, app.status, { ...saved, failed: r.skipped !== "in_progress", retryAfter: r.retryAfterSeconds }));
        continue;
      }
      results.push(view(app.id, r.stored, { shares: r.result?.sharesAllotted ?? null, applied: r.result?.sharesApplied ?? null, lastChecked: new Date(deps.now()).toISOString() }));
    } catch {
      results.push(view(null, "error", { failed: true }));
    }
  }

  return {
    status: 200,
    body: {
      ok: true,
      ipo: { id: ipo.id, name: ipo.name, slug: ipo.slug, allotment_date: ipo.allotment_date, registrar: registrar?.name ?? null, automatic, manual_url: manualUrl },
      results,
    },
  };
}
