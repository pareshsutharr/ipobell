// import-registrar-issues — stores a registrar's own issue ids for our IPOs from a list sent by the team's importer.
//
//   POST { driver: "kfintech", issues: [{ id, name }, ...] }      header  x-import-key: <REGISTRAR_IMPORT_KEY>
//
// Used for KFintech, whose allotment lookup needs the issue id of the IPO. This function does not fetch
// anything from a registrar: it only receives a list, matches it to our KFintech IPOs and stores an id where
// the match is clear. An id the team entered is never overwritten. No PAN is involved.
// Saving a new id re-queues the people already tracking that IPO (database trigger), so they get their result.

import { adminClient } from "../_shared/auth.ts";
import { envOptional } from "../_shared/env.ts";
import { error, handleOptions, json, readJson } from "../_shared/http.ts";
import { type IpoToMatch, parseIssueList, planImport } from "../_shared/issue-import.ts";
import { addDays, istDate } from "../_shared/mappers.ts";
import { SWITCHED_DRIVERS } from "../_shared/registrars.ts";

function sameKey(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;
  if (req.method !== "POST") return error("Method not allowed", 405);

  const expected = envOptional("REGISTRAR_IMPORT_KEY");
  if (!expected || expected.length < 24) return error("The importer is not set up on the server.", 503);
  const given = req.headers.get("x-import-key") ?? "";
  if (!given || !sameKey(given, expected)) return error("Unauthorized", 401);

  const body = await readJson<{ driver?: unknown; issues?: unknown }>(req);
  const driver = typeof body.driver === "string" ? body.driver.toLowerCase() : "";
  if (!SWITCHED_DRIVERS.has(driver)) return error("This registrar does not use stored issue ids.", 400);
  const issues = parseIssueList(body.issues);
  if (!issues) return error("issues must be a list of { id, name }.", 400);
  if (!issues.length) return error("The list has no usable entries.", 400);

  const admin = adminClient();
  // Our IPOs with this registrar that people may still check: not listed yet, or listed in the last 45 days.
  const since = addDays(istDate(), -45);
  const { data: ipos, error: iErr } = await admin.from("ipos").select("id, name, listing_date").eq("registrar->>driver", driver).or(`listing_date.is.null,listing_date.gte.${since}`).limit(500);
  if (iErr) return error("Could not read IPOs", 500);
  const ids = (ipos ?? []).map((i) => i.id as string);
  const { data: refs, error: rErr } = ids.length ? await admin.from("registrar_issue_refs").select("ipo_id, client_id").eq("driver", driver).in("ipo_id", ids) : { data: [], error: null };
  if (rErr) return error("Could not read stored ids", 500);
  const stored = new Map((refs ?? []).map((r) => [r.ipo_id as string, r.client_id as string]));
  const list: IpoToMatch[] = (ipos ?? []).map((i) => ({ id: i.id as string, name: i.name as string, storedId: stored.get(i.id as string) ?? null }));

  const plan = planImport(issues, list);
  const saved: { ipo: string; id: string }[] = [];
  const failed: string[] = [];
  for (const s of plan.store) {
    // insert only: if someone stored an id for this IPO in the meantime, theirs stays
    const { error: sErr } = await admin.from("registrar_issue_refs").insert({ ipo_id: s.ipoId, driver, client_id: s.issue.id, matched_name: s.issue.name.slice(0, 200) });
    if (sErr) failed.push(s.ipoName);
    else saved.push({ ipo: s.ipoName, id: s.issue.id });
  }

  return json({
    ok: true,
    driver,
    received: issues.length,
    ipos_considered: list.length,
    stored: saved,
    unchanged: plan.unchanged.length,
    conflicts: plan.conflicts.map((c) => ({ ipo: c.ipoName, stored: c.storedId, listed: c.listedId })),
    unclear: plan.unclear.map((u) => u.ipoName),
    not_listed: plan.notListed.map((n) => n.ipoName),
    failed,
  });
});
