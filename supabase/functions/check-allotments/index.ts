// check-allotments — queries registrars for saved applications and pushes results.
//
// Cron / admin (x-cron-secret):  POST {}                       → process all due applications (batch)
//                                POST { probe: {driver, ipo_name, pan} } → dry-run a driver (no DB writes)
// App (user JWT, real account):  POST { ipo_id, pan_ids: [] }  → family check: one result per selected person
//                                POST { application_id }       → check one of the caller's applications now (older app versions)
//
// Statuses stored: allotted / partial / not_allotted (final, pushed to the applicant)
//                  not_applied (registrar has no application for this PAN; looked at again for two days)
//                  not_found (result not out yet; retried every 40 min) · error (lookup failed; every 30 min)
//                  manual (registrar is checked on its own page).
// The app is told `pending` for not_found and `lookup_failed` for error. A failed lookup is never "not allotted".
//
// Protection of the registrars (database-backed, so it also holds across separate runs):
//   · registrar_gate    spaces requests to one registrar and pauses it after repeated failures
//   · claim_application_check  one lookup at a time per person and IPO
//   · a saved final result is returned as is; other results are not asked for again within a short gap
// There is no daily limit on checks.

import { adminClient, AuthError, isTrustedCaller, requireUser } from "../_shared/auth.ts";
import { parseCheckRequest } from "../_shared/allotment.ts";
import { type AppRow, type Deps, type DueRow, familyCheck, type Gate, type IpoRow, type PanRow, processRow } from "../_shared/allotment-run.ts";
import { error, handleOptions, json, readJson, sleep } from "../_shared/http.ts";
import { istDate } from "../_shared/mappers.ts";
import { dispatchToUser } from "../_shared/notify.ts";
import { AUTO_DRIVERS, checkAllotment, type Issue, manualUrlFor, type RegistrarInfo } from "../_shared/registrars.ts";

type Admin = ReturnType<typeof adminClient>;

const BATCH_BUDGET_MS = 100_000;

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;
  if (req.method !== "POST") return error("Method not allowed", 405);
  const body = await readJson<{ application_id?: string; probe?: { driver: string; ipo_name: string; pan: string }; limit?: number }>(req);
  const admin = adminClient();
  const deps = realDeps(admin);

  // ------------------------------------------------------------------ trusted: probe / batch
  if (isTrustedCaller(req)) {
    if (body.probe) {
      const r = await checkAllotment(body.probe.driver, body.probe.ipo_name, body.probe.pan, null, { switchedOn: true });
      return json({ ok: true, probe: r });
    }
    const { data, error: dErr } = await admin.rpc("due_applications", { p_limit: body.limit ?? 50 });
    if (dErr) return error(dErr.message, 500);
    const rows = (data ?? []) as DueRow[];
    const summary = { processed: 0, allotted: 0, not_allotted: 0, not_applied: 0, not_found: 0, manual: 0, errors: 0, skipped: 0, pushed: 0 };
    const started = Date.now();
    for (const row of rows) {
      if (Date.now() - started > BATCH_BUDGET_MS) break; // the rest stay due and are picked up by the next run
      const r = await processRow(deps, row, { push: true });
      if (r.stored === null) {
        summary.skipped++;
        continue;
      }
      summary.processed++;
      if (r.stored === "allotted" || r.stored === "partial") summary.allotted++;
      else if (r.stored === "not_allotted") summary.not_allotted++;
      else if (r.stored === "not_applied") summary.not_applied++;
      else if (r.stored === "not_found") summary.not_found++;
      else if (r.stored === "manual") summary.manual++;
      else summary.errors++;
      if (r.pushed) summary.pushed++;
    }
    return json({ ok: true, ...summary });
  }

  // ------------------------------------------------------------------ user
  let user: { id: string; isAnonymous: boolean };
  try {
    user = await requireUser(req);
  } catch (e) {
    return error(e instanceof AuthError ? e.message : "Unauthorized", 401);
  }
  // Checking allotment needs a real account. A guest's saved data is untouched and comes back once they sign up.
  if (user.isAnonymous) return error("Create an account or sign in to check allotment.", 403, { code: "SIGN_IN_REQUIRED" });

  const request = parseCheckRequest(body);
  if (request.kind === "invalid") return error(request.message, 400, { code: "INVALID_REQUEST" });
  if (request.kind === "family") {
    const reply = await familyCheck(deps, user.id, request.ipoId, request.panIds);
    return json(reply.body, reply.status);
  }

  // ------------------------------------------------------------------ user: check one application now (older app versions)
  const { data: app, error: aErr } = await admin
    .from("ipo_applications")
    .select("id, user_id, ipo_id, pan_id, application_no, status, check_count, ipos!inner(slug, name, registrar, allotment_date, listing_date)")
    .eq("id", request.applicationId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (aErr) return error("Could not read the application", 500);
  if (!app) return error("Application not found", 404);

  const { data: pan, error: pErr } = await admin.rpc("decrypt_pan_admin", { p_application_id: app.id });
  if (pErr || !pan) return error("Could not read PAN", 500);

  // deno-lint-ignore no-explicit-any
  const ipo = (app as any).ipos as { slug: string; name: string; registrar: RegistrarInfo | null; allotment_date: string | null; listing_date: string | null };
  const row: DueRow = {
    application_id: app.id as string,
    user_id: user.id,
    ipo_id: app.ipo_id as string,
    slug: ipo.slug,
    ipo_name: ipo.name,
    registrar: ipo.registrar,
    allotment_date: ipo.allotment_date,
    listing_date: ipo.listing_date,
    pan: pan as string,
    application_no: app.application_no as string | null,
    status: app.status as string,
    check_count: app.check_count as number,
    registrar_driver: ipo.registrar?.driver ?? null,
  };
  const r = await processRow(deps, row, { manualCheck: true, push: true });
  const driver = (row.registrar_driver ?? "").toLowerCase();
  // Older app versions know these statuses only; "no application found" is reported to them as "no record yet".
  const legacy = r.stored === null ? "error" : r.stored === "not_applied" ? "not_found" : r.stored === "partial" ? "allotted" : r.stored;
  return json({
    ok: legacy === "allotted" || legacy === "not_allotted" || legacy === "not_found",
    status: legacy,
    shares_allotted: r.result?.sharesAllotted ?? null,
    shares_applied: r.result?.sharesApplied ?? null,
    message: r.stored === null ? "The registrar is busy. Try again in a minute." : r.result?.message ?? "",
    manual_url: r.result?.manualUrl ?? manualUrlFor(row.registrar),
    registrar: row.registrar?.name ?? null,
    auto_supported: AUTO_DRIVERS.has(driver),
  });
});

// ---------------------------------------------------------------------------------------------------------
// The real operations behind the checker (see _shared/allotment-run.ts). Each registrar helper falls back to the
// behaviour before 17 Nov 2026 if its database function is not there yet, so the scheduled run keeps working
// whether this code or the migration is deployed first.
// ---------------------------------------------------------------------------------------------------------
function realDeps(admin: Admin): Deps {
  return {
    now: () => Date.now(),
    today: () => istDate(),
    sleep,
    claim: (id) => claim(admin, id),
    takeTurn: (driver) => takeTurn(admin, driver),
    isSwitchedOn: (driver) => isSwitchedOn(admin, driver),
    report: (driver, ok) => report(admin, driver, ok),
    knownIssue: (ipoId, driver) => knownIssue(admin, ipoId, driver),
    rememberIssue: (ipoId, driver, issue) => rememberIssue(admin, ipoId, driver, issue),
    lookup: checkAllotment,
    updateApplication: async (id, patch) => {
      await admin.from("ipo_applications").update(patch).eq("id", id);
    },
    panLabel: (id) => panLabel(admin, id),
    push: async (item) => {
      const r = await dispatchToUser(admin, item.userId, { type: "allotment_result", ipoId: item.ipoId, slug: item.slug, name: item.name, dedupeKey: item.dedupeKey, title: item.title, body: item.body, data: item.data }, "allotment");
      return r.sent;
    },
    ownPans: async (userId, ids) => {
      const { data, error: e } = await admin.from("user_pans").select("id, label, relation, pan_last4, holder_confirmed").eq("user_id", userId).in("id", ids);
      return e ? null : ((data ?? []) as PanRow[]);
    },
    ipo: async (id) => {
      const { data, error: e } = await admin.from("ipos").select("id, slug, name, registrar, allotment_date, listing_date").eq("id", id).maybeSingle();
      return e ? undefined : ((data as IpoRow | null) ?? null);
    },
    ensureApplication: async (userId, ipoId, panId) => {
      const { data, error: e } = await admin.rpc("ensure_application", { p_user_id: userId, p_ipo_id: ipoId, p_pan_id: panId });
      if (e) return null;
      return ((Array.isArray(data) ? data[0] : data) as AppRow | null) ?? null;
    },
    decryptPan: async (applicationId) => {
      const { data, error: e } = await admin.rpc("decrypt_pan_admin", { p_application_id: applicationId });
      return e || typeof data !== "string" || !data ? null : data;
    },
  };
}

async function takeTurn(admin: Admin, driver: string): Promise<Gate> {
  const { data, error: e } = await admin.rpc("registrar_gate", { p_driver: driver });
  const g = (Array.isArray(data) ? data[0] : data) as { auto_enabled: boolean; wait_ms: number; blocked_until: string | null } | null;
  if (e || !g) return { enabled: AUTO_DRIVERS.has(driver), waitMs: 0, blockedUntil: null };
  return { enabled: Boolean(g.auto_enabled), waitMs: Math.max(0, Number(g.wait_ms) || 0), blockedUntil: g.blocked_until ?? null };
}

/** Whether a registrar is switched on for automatic checks, without taking a turn. */
async function isSwitchedOn(admin: Admin, driver: string): Promise<boolean> {
  const { data, error: e } = await admin.from("registrar_state").select("auto_enabled").eq("driver", driver).maybeSingle();
  if (e) return AUTO_DRIVERS.has(driver);
  return Boolean(data?.auto_enabled);
}

async function report(admin: Admin, driver: string, ok: boolean): Promise<void> {
  await admin.rpc("registrar_report", { p_driver: driver, p_ok: ok });
}

async function claim(admin: Admin, applicationId: string): Promise<boolean> {
  const { data, error: e } = await admin.rpc("claim_application_check", { p_application_id: applicationId, p_seconds: 90 });
  return e ? true : data === true;
}

async function knownIssue(admin: Admin, ipoId: string, driver: string): Promise<Issue | null> {
  const { data } = await admin.from("registrar_issue_refs").select("client_id, matched_name").eq("ipo_id", ipoId).eq("driver", driver).maybeSingle();
  return data?.client_id ? { id: data.client_id as string, name: data.matched_name as string } : null;
}

async function rememberIssue(admin: Admin, ipoId: string, driver: string, issue: Issue): Promise<void> {
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(issue.id)) return;
  await admin.from("registrar_issue_refs").upsert({ ipo_id: ipoId, driver, client_id: issue.id, matched_name: issue.name.slice(0, 200), matched_at: new Date().toISOString() }, { onConflict: "ipo_id,driver" });
}

/** The family member's name for a push. No part of the PAN is included. */
async function panLabel(admin: Admin, applicationId: string): Promise<string | null> {
  const { data } = await admin.from("ipo_applications").select("user_pans(label)").eq("id", applicationId).maybeSingle();
  // deno-lint-ignore no-explicit-any
  const p = (data as any)?.user_pans as { label: string } | null;
  return p?.label ?? null;
}
