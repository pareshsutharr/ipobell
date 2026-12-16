// sector-alerts — once a day: give new IPOs a sector, then tell business owners in that sector.
//
// POST {}               → called by pg_cron (x-cron-secret)
// POST { "dry": true }  → says what it would classify and send; writes and sends nothing
//
// A sector entered by the team always wins. Owners are those who chose a sector at sign-up. The alert uses the
// person's "new IPO" switch. Needs ANTHROPIC_API_KEY to classify; without it only already classified IPOs are used.
// Trusted callers only.

import { adminClient, isTrustedCaller } from "../_shared/auth.ts";
import { envOptional } from "../_shared/env.ts";
import { claudeJson } from "../_shared/claude.ts";
import { claudeClient } from "../_shared/claude-client.ts";
import { error, handleOptions, json, readJson } from "../_shared/http.ts";
import { dispatchToUser } from "../_shared/notify.ts";
import { parseSector, planAlerts, SECTOR_PROMPT, SECTOR_SCHEMA, type Owner, type SectorIpo } from "../_shared/sector-alerts.ts";

const CLASSIFY_PER_RUN = 20;

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;
  if (req.method !== "POST") return error("Method not allowed", 405);
  if (!isTrustedCaller(req)) return error("Unauthorized", 401);
  const { dry } = await readJson<{ dry?: boolean }>(req);
  const admin = adminClient();

  const { data: ipos, error: ipoErr } = await admin.from("ipos").select("id, slug, name, display_name, about").in("status", ["upcoming", "open"]).order("created_at", { ascending: false }).limit(100);
  if (ipoErr) return error(ipoErr.message, 500);
  const ids = (ipos ?? []).map((i) => i.id as string);
  const [team, feed] = await Promise.all([
    admin.from("ipo_admin_data").select("ipo_id, sector").in("ipo_id", ids),
    admin.from("ipo_feed_sector").select("ipo_id, sector").in("ipo_id", ids),
  ]);
  if (team.error || feed.error) return error((team.error ?? feed.error)!.message, 500);
  const sectorOf = new Map<string, string>();
  for (const r of feed.data ?? []) sectorOf.set(r.ipo_id as string, r.sector as string);
  for (const r of team.data ?? []) if (r.sector) sectorOf.set(r.ipo_id as string, r.sector as string);

  // 1. Classify the ones with a description and no sector yet.
  const apiKey = envOptional("ANTHROPIC_API_KEY");
  const client = apiKey ? claudeClient(apiKey) : null;
  const model = envOptional("ANTHROPIC_MODEL");
  const classified: { slug: string; sector: string }[] = [];
  const failed: string[] = [];
  for (const ipo of (ipos ?? []).filter((i) => !sectorOf.has(i.id as string) && i.about).slice(0, CLASSIFY_PER_RUN)) {
    if (!client) break;
    try {
      const r = await claudeJson({ client, model, system: SECTOR_PROMPT, prompt: String(ipo.about).slice(0, 3000), schema: SECTOR_SCHEMA, effort: "low", maxTokens: 4000, timeoutMs: 30_000 });
      const sector = parseSector(r.data);
      if (!sector) continue;
      if (!dry) {
        const { error: insErr } = await admin.from("ipo_feed_sector").upsert({ ipo_id: ipo.id, sector }, { onConflict: "ipo_id", ignoreDuplicates: true });
        if (insErr) throw new Error(insErr.message);
      }
      sectorOf.set(ipo.id as string, sector);
      classified.push({ slug: ipo.slug as string, sector });
    } catch {
      failed.push(ipo.slug as string); // tried again tomorrow
    }
  }

  // 2. Business owners and what they have already been told.
  const { data: profiles, error: pErr } = await admin.from("profiles").select("id, sector:onboarding->business->>sector").not("onboarding->business->>sector", "is", null).limit(5000);
  if (pErr) return error(pErr.message, 500);
  const owners: Owner[] = (profiles ?? []).map((p) => ({ user_id: (p as { id: string }).id, sector: (p as unknown as { sector: string }).sector }));
  const named: SectorIpo[] = (ipos ?? []).filter((i) => sectorOf.has(i.id as string)).map((i) => ({ id: i.id as string, slug: i.slug as string, name: (i.display_name as string | null) ?? (i.name as string), sector: sectorOf.get(i.id as string)! }));
  const { data: log, error: logErr } = await admin.from("notification_log").select("dedupe_key").eq("type", "sector_ipo").limit(10000);
  if (logErr) return error(logErr.message, 500);

  const plan = planAlerts(named, owners, new Set((log ?? []).map((l) => l.dedupe_key as string)));
  if (dry) return json({ ok: true, dry: true, classified, failed, wouldSend: plan.length });

  let sent = 0;
  for (const a of plan) {
    const r = await dispatchToUser(
      admin,
      a.userId,
      { type: "sector_ipo", ipoId: a.ipo.id, slug: a.ipo.slug, dedupeKey: a.dedupeKey, title: a.title, body: a.body, data: { type: "sector_ipo", sector: a.ipo.sector, user_id: a.userId, url: `beipoready://business/peers?sector=${encodeURIComponent(a.ipo.sector)}` } },
      "new_ipo",
    );
    if (r.sent) sent++;
  }
  return json({ ok: true, classified, failed, planned: plan.length, sent });
});
