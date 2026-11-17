// Registrar allotment-status drivers. Each driver queries the registrar's public status service
// for one PAN and returns a normalised result. Unknown / protected registrars return `manual`.
//
// Supported automatically: MUFG Intime (ex Link Intime), Bigshare.
// Automatic only when switched on in public.registrar_state: KFintech (see the KFintech section below).
// Manual (CAPTCHA / WAF / undocumented): Maashitla, Skyline, Cameo, Purva and everything else.
//
// None of these are documented public APIs. They are the services the registrars' own status pages call.
// The drivers identify themselves honestly (see UA), never solve or bypass a CAPTCHA, and treat every refusal,
// timeout or unexpected answer as "could not check" so the app falls back to the assisted check.
//
// What each status means:
//   allotted / not_allotted   the registrar found the application and reported the shares
//   not_applied               the registrar lists this IPO and reports no application for this PAN
//   not_found                 the result is not available yet (the IPO is not on the registrar's list, or no result field)
//   manual                    this registrar cannot be checked automatically (or the IPO could not be matched safely)
//   error                     the lookup could not be completed; never read as "not allotted"

export type AllotmentStatus = "allotted" | "not_allotted" | "not_applied" | "not_found" | "manual" | "error";

/** One issue on a registrar's own list: its id there and its spelling of the name. */
export interface Issue {
  id: string;
  name: string;
}

export interface AllotmentResult {
  status: AllotmentStatus;
  sharesAllotted: number | null;
  sharesApplied: number | null;
  amountRefunded: number | null;
  category: string | null;
  applicationNo: string | null;
  message: string;
  manualUrl?: string | null;
  /** The registrar issue this lookup used, when it was matched during this call (so the caller can remember it). */
  issue?: Issue | null;
}

export interface CheckOptions {
  /** The registrar issue remembered from an earlier confident match. Skips matching by name. */
  issue?: Issue | null;
  /** Whether a driver that is "automatic only when switched on" (KFintech) may be used. Default: no. */
  switchedOn?: boolean;
}

export interface RegistrarInfo {
  name?: string | null;
  driver?: string | null;
  status_page?: string | null;
  website?: string | null;
}

const UA = "BeIPOReady/1.0 (+https://beipoready.com; allotment status check on behalf of the applicant)";
const TIMEOUT_MS = 20_000;

export const AUTO_DRIVERS = new Set(["mufg", "linkintime", "bigshare"]);
/** Checked automatically only while public.registrar_state.auto_enabled is true for the driver. */
export const SWITCHED_DRIVERS = new Set(["kfintech"]);

export function manualUrlFor(reg: RegistrarInfo | null | undefined): string | null {
  return reg?.status_page || reg?.website || null;
}

// ---------------------------------------------------------------------------
// Company-name matching (registrar lists use their own spelling)
// ---------------------------------------------------------------------------
const STOP = new Set(["limited", "ltd", "ltd.", "private", "pvt", "pvt.", "ipo", "sme", "india", "the", "and", "&", "of", "-", "–"]);

export function normalizeName(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((t) => t && !STOP.has(t));
}

export function nameScore(a: string, b: string): number {
  const ta = normalizeName(a);
  const tb = new Set(normalizeName(b));
  if (!ta.length || !tb.size) return 0;
  let hit = 0;
  for (const t of ta) if (tb.has(t)) hit++;
  const prefix = ta.slice(0, 2).every((t) => tb.has(t)) ? 0.15 : 0;
  return hit / Math.max(ta.length, tb.size) + prefix;
}

export function bestMatch<T extends { name: string }>(target: string, candidates: T[], minScore = 0.6): T | null {
  let best: T | null = null;
  let bestScore = 0;
  for (const c of candidates) {
    const s = nameScore(target, c.name);
    if (s > bestScore) {
      bestScore = s;
      best = c;
    }
  }
  return bestScore >= minScore ? best : null;
}

export type IssueMatch = { kind: "match"; issue: Issue; exact: boolean } | { kind: "none" } | { kind: "ambiguous" };

const MATCH_MIN_SCORE = 0.6;
const MATCH_MIN_LEAD = 0.15;

/**
 * Find our IPO on a registrar's list without guessing. A PAN is only ever sent against an issue that matches
 * clearly: either the names are the same once the noise words are removed, or one candidate scores well and is
 * clearly ahead of every other. Two candidates that look alike give "ambiguous", and the caller does not look up.
 */
export function matchIssue(target: string, candidates: Issue[]): IssueMatch {
  const key = normalizeName(target).join(" ");
  if (!key) return { kind: "none" };
  const usable = candidates.filter((c) => c && typeof c.id === "string" && c.id && typeof c.name === "string" && c.name);
  const exact = usable.filter((c) => normalizeName(c.name).join(" ") === key);
  if (exact.length === 1) return { kind: "match", issue: { id: exact[0].id, name: exact[0].name }, exact: true };
  if (exact.length > 1) return new Set(exact.map((c) => c.id)).size === 1 ? { kind: "match", issue: { id: exact[0].id, name: exact[0].name }, exact: true } : { kind: "ambiguous" };
  const scored = usable.map((c) => ({ c, s: nameScore(target, c.name) })).sort((a, b) => b.s - a.s);
  if (!scored.length || scored[0].s < MATCH_MIN_SCORE) return { kind: "none" };
  if (scored.length > 1 && scored[1].c.id !== scored[0].c.id && scored[0].s - scored[1].s < MATCH_MIN_LEAD) return { kind: "ambiguous" };
  return { kind: "match", issue: { id: scored[0].c.id, name: scored[0].c.name }, exact: false };
}

function blank(status: AllotmentStatus, message: string, reg: RegistrarInfo | null, extra: Partial<AllotmentResult> = {}): AllotmentResult {
  return { status, sharesAllotted: null, sharesApplied: null, amountRefunded: null, category: null, applicationNo: null, message, manualUrl: manualUrlFor(reg), ...extra };
}

/** The issue to look up: the remembered one, or a clear match on the registrar's list. Otherwise the result to return. */
async function pickIssue(ipoName: string, reg: RegistrarInfo | null, known: Issue | null | undefined, list: () => Promise<Issue[]>, registrarName: string): Promise<{ issue: Issue; fresh: boolean } | { stop: AllotmentResult }> {
  if (known?.id) return { issue: known, fresh: false };
  const m = matchIssue(ipoName, await list());
  if (m.kind === "match") return { issue: m.issue, fresh: true };
  if (m.kind === "ambiguous") return { stop: blank("manual", `This IPO could not be matched safely on ${registrarName}'s list. Please check on the registrar's page.`, reg) };
  return { stop: blank("not_found", `IPO not listed on ${registrarName} yet`, reg) };
}

export function num(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const cleaned = String(v).replace(/[^0-9.-]/g, "");
  if (!/[0-9]/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

async function fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal, headers: { "User-Agent": UA, ...(init.headers ?? {}) } });
  } finally {
    clearTimeout(t);
  }
}

// ---------------------------------------------------------------------------
// MUFG Intime (formerly Link Intime)
// ---------------------------------------------------------------------------
const MUFG_BASE = "https://in.mpms.mufg.com/Initial_Offer";

function xmlBlocks(xml: string, tag: string): Record<string, string>[] {
  const out: Record<string, string>[] = [];
  const re = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const rec: Record<string, string> = {};
    const inner = m[1];
    const fre = /<([A-Za-z0-9_]+)>([\s\S]*?)<\/\1>/g;
    let f: RegExpExecArray | null;
    while ((f = fre.exec(inner))) rec[f[1]] = f[2].trim();
    out.push(rec);
  }
  return out;
}

async function mufgJson<T = unknown>(path: string, body: unknown): Promise<T> {
  const res = await fetchWithTimeout(`${MUFG_BASE}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`MUFG ${path} HTTP ${res.status}`);
  const j = (await res.json()) as { d: T };
  return j.d;
}

export async function mufgCompanies(): Promise<{ id: string; name: string }[]> {
  const xml = await mufgJson<string>("IPO.aspx/GetDetails", {});
  return xmlBlocks(xml, "Table").map((r) => ({ id: r.company_id, name: r.companyname?.replace(/ /g, " ") ?? "" })).filter((c) => c.id && c.name);
}

/** MUFG's answer for one PAN → result. No rows means the registrar has no application for this PAN. */
export function parseMufg(rows: Record<string, string>[], reg: RegistrarInfo | null = null): AllotmentResult {
  if (!rows.length) return blank("not_applied", "No application found for this PAN", reg);
  const allotted = rows.reduce((s, r) => s + (num(r.ALLOT) ?? 0), 0);
  const applied = rows.reduce((s, r) => s + (num(r.SHARES) ?? 0), 0);
  const refund = rows.reduce((s, r) => s + (num(r.RFNDAMT) ?? 0), 0);
  return {
    status: allotted > 0 ? "allotted" : "not_allotted",
    sharesAllotted: allotted,
    sharesApplied: applied || null,
    amountRefunded: refund || null,
    category: rows[0].PEMNDG ?? null,
    applicationNo: rows[0].RFNDNO ?? null,
    message: allotted > 0 ? `Allotted ${allotted} shares` : "Not allotted",
  };
}

export async function checkMufg(ipoName: string, pan: string, reg: RegistrarInfo | null, opts: CheckOptions = {}): Promise<AllotmentResult> {
  const picked = await pickIssue(ipoName, reg, opts.issue, mufgCompanies, "MUFG Intime");
  if ("stop" in picked) return picked.stop;
  const token = await mufgJson<string>("IPO.aspx/generateToken", {});
  const xml = await mufgJson<string>("IPO.aspx/SearchOnPan", { clientid: picked.issue.id, PAN: pan, IFSC: "", CHKVAL: "1", token });
  if (typeof xml !== "string") throw new Error("MUFG returned an unexpected answer");
  return { ...parseMufg(xmlBlocks(xml, "Table"), reg), issue: picked.fresh ? picked.issue : null };
}

// ---------------------------------------------------------------------------
// Bigshare
// ---------------------------------------------------------------------------
const BIGSHARE_BASE = "https://ipo.bigshareonline.com";

export async function bigshareCompanies(): Promise<{ id: string; name: string }[]> {
  const res = await fetchWithTimeout(`${BIGSHARE_BASE}/IPO_Status.html`);
  if (!res.ok) throw new Error(`Bigshare page HTTP ${res.status}`);
  const html = await res.text();
  const out: { id: string; name: string }[] = [];
  const re = /<option value="(\d+)">([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) out.push({ id: m[1], name: m[2].trim() });
  return out;
}

/** Bigshare's answer for one PAN → result. */
export function parseBigshare(d: Record<string, unknown> & { Records?: Record<string, unknown>[] }, reg: RegistrarInfo | null = null): AllotmentResult {
  const status = String(d.Status ?? "").toUpperCase();
  // A CAPTCHA or token demand is not an answer about the PAN. It is never solved or bypassed here.
  if (/CAPTCHA|TOKEN/.test(status) || /captcha/i.test(String(d.Message ?? ""))) throw new Error("Bigshare asked for a CAPTCHA");
  if (status.includes("NOTFOUND") || status.includes("NOT FOUND")) return blank("not_applied", "No application found for this PAN", reg);
  const records = Array.isArray(d.Records) && d.Records.length ? d.Records : [d];
  let allotted = 0;
  let applied = 0;
  let sawAllotField = false;
  for (const r of records) {
    const a = String(r.ALLOTED ?? r.H_ALLOTED ?? "");
    if (a) sawAllotField = true;
    if (!/NON/i.test(a)) allotted += num(a) ?? 0;
    applied += num(r.APPLIED ?? r.H_APPLIED) ?? 0;
  }
  if (!sawAllotField) return blank("not_found", "No result yet", reg);
  return {
    status: allotted > 0 ? "allotted" : "not_allotted",
    sharesAllotted: allotted,
    sharesApplied: applied || null,
    amountRefunded: null,
    category: null,
    applicationNo: String(records[0].APPLICATION_NO ?? records[0].H_APPLICATION_NO ?? "") || null,
    message: allotted > 0 ? `Allotted ${allotted} shares` : "Not allotted",
  };
}

export async function checkBigshare(ipoName: string, pan: string, reg: RegistrarInfo | null, opts: CheckOptions = {}): Promise<AllotmentResult> {
  const picked = await pickIssue(ipoName, reg, opts.issue, bigshareCompanies, "Bigshare");
  if ("stop" in picked) return picked.stop;
  const res = await fetchWithTimeout(`${BIGSHARE_BASE}/Data.aspx/FetchIpodetails`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8", Accept: "application/json" },
    body: JSON.stringify({ Applicationno: "", Company: picked.issue.id, SelectionType: "PN", PanNo: pan, txtcsdl: "", txtDPID: "", txtClId: "", ddlType: "0", lang: "en" }),
  });
  if (!res.ok) throw new Error(`Bigshare lookup HTTP ${res.status}`);
  const j = (await res.json()) as { d?: Record<string, unknown> & { Records?: Record<string, unknown>[] } };
  if (!j || typeof j.d !== "object" || j.d === null) throw new Error("Bigshare returned an unexpected answer");
  return { ...parseBigshare(j.d, reg), issue: picked.fresh ? picked.issue : null };
}

// ---------------------------------------------------------------------------
// KFintech
//
// Adapted from the owner's PEEK project (its KFintech adapter only). The status site is a single-page app: its
// issue list sits inside the site's script file, and the lookup is the web service that page calls, with the PAN
// in a request header (never in the URL). Differences from PEEK, on purpose:
//   * requests carry this app's own User-Agent, not a browser's, and no made-up Origin or Referer;
//   * the lookup address is fixed here and is never taken from a downloaded file;
//   * error text never includes the registrar's reply or anything from the request.
// Used only while public.registrar_state.auto_enabled is true for "kfintech".
// ---------------------------------------------------------------------------
const KFIN_SITE = "https://ipostatus.kfintech.com/";
const KFIN_LOOKUP = "https://0uz601ms56.execute-api.ap-south-1.amazonaws.com/prod/api/query?type=pan";
const KFIN_MAX_BUNDLE = 8_000_000;

/** The site's main script file, from its home page. null when the page does not name one. */
export function kfintechBundlePath(html: string): string | null {
  return /(?:\.\/|\/)?(static\/js\/main\.[A-Za-z0-9]+\.js)/.exec(html)?.[1] ?? null;
}

/** The issue list embedded in the site's script: the first JSON array that holds objects with clientId and name. */
export function kfintechIssuesFromBundle(source: string): Issue[] {
  const direct = issuesIn(source);
  if (direct.length || !source.includes('\\"clientId\\"')) return direct;
  return issuesIn(source.replaceAll('\\"', '"')); // the list is sometimes embedded as an escaped string
}

function issuesIn(source: string): Issue[] {
  let idx = source.indexOf('"clientId"');
  let tries = 0;
  while (idx >= 0 && tries++ < 50) {
    const start = source.lastIndexOf("[", idx);
    if (start >= 0) {
      let depth = 0;
      let quoted = false;
      let escaped = false;
      for (let pos = start; pos < source.length && pos - start < 2_000_000; pos++) {
        const ch = source[pos];
        if (quoted) {
          if (escaped) escaped = false;
          else if (ch === "\\") escaped = true;
          else if (ch === '"') quoted = false;
          continue;
        }
        if (ch === '"') quoted = true;
        else if (ch === "[") depth++;
        else if (ch === "]" && --depth === 0) {
          const candidate = source.slice(start, pos + 1);
          {
            try {
              const parsed: unknown = JSON.parse(candidate);
              if (Array.isArray(parsed)) {
                const out: Issue[] = [];
                for (const item of parsed) {
                  if (!item || typeof item !== "object") continue;
                  const r = item as Record<string, unknown>;
                  const id = String(r.clientId ?? "").trim();
                  const name = String(r.name ?? "").trim();
                  if (/^[A-Za-z0-9_-]{1,40}$/.test(id) && name && name.length <= 200) out.push({ id, name });
                }
                if (out.length) return out;
              }
            } catch {
              // not JSON; try the next place
            }
          }
          break;
        }
      }
    }
    idx = source.indexOf('"clientId"', idx + 1);
  }
  return [];
}

export async function kfintechCompanies(): Promise<Issue[]> {
  const page = await fetchWithTimeout(KFIN_SITE);
  if (!page.ok) throw new Error(`KFintech page HTTP ${page.status}`);
  const path = kfintechBundlePath(await page.text());
  if (!path) throw new Error("KFintech issue list could not be located");
  const res = await fetchWithTimeout(KFIN_SITE + path);
  if (!res.ok) throw new Error(`KFintech script HTTP ${res.status}`);
  if (!/javascript|ecmascript/i.test(res.headers.get("content-type") ?? "")) throw new Error("KFintech issue list is not available");
  const source = await res.text();
  if (source.length > KFIN_MAX_BUNDLE) throw new Error("KFintech issue list is larger than expected");
  const issues = kfintechIssuesFromBundle(source);
  if (!issues.length) throw new Error("KFintech issue list was empty or has changed");
  return issues;
}

/** KFintech's answer for one PAN → result. Anything that is not a clear answer throws, so it is reported as "could not check". */
export function parseKfintech(data: unknown, reg: RegistrarInfo | null = null): AllotmentResult {
  const records = data && typeof data === "object" ? (data as { data?: unknown }).data : null;
  if (!Array.isArray(records)) throw new Error("KFintech returned an unexpected answer");
  if (!records.length) return blank("not_applied", "No application found for this PAN", reg);
  let allotted = 0;
  let applied = 0;
  let sawShares = false;
  for (const record of records) {
    if (!record || typeof record !== "object") throw new Error("KFintech returned an unexpected answer");
    const r = record as Record<string, unknown>;
    const a = r.All_Shares;
    const b = r.App_Shares;
    if (a === undefined && b === undefined) {
      const text = Object.values(r).map((v) => String(v ?? "")).join(" ");
      if (/no\s*record|not\s*found|not\s*applied|no\s*data/i.test(text)) continue;
      throw new Error("KFintech returned an unexpected answer");
    }
    const na = a === null || a === undefined || a === "" ? 0 : num(a);
    const nb = b === null || b === undefined || b === "" ? 0 : num(b);
    if (na === null || nb === null || na < 0 || nb < 0 || !Number.isInteger(na) || !Number.isInteger(nb)) throw new Error("KFintech returned a share count that could not be read");
    sawShares = true;
    allotted += na;
    applied += nb;
  }
  if (!sawShares) return blank("not_applied", "No application found for this PAN", reg);
  return {
    status: allotted > 0 ? "allotted" : "not_allotted",
    sharesAllotted: allotted,
    sharesApplied: applied || null,
    amountRefunded: null,
    category: null,
    applicationNo: null,
    message: allotted > 0 ? `Allotted ${allotted} shares` : "Not allotted",
  };
}

export async function checkKfintech(ipoName: string, pan: string, reg: RegistrarInfo | null, opts: CheckOptions = {}): Promise<AllotmentResult> {
  const picked = await pickIssue(ipoName, reg, opts.issue, kfintechCompanies, "KFintech");
  if ("stop" in picked) return picked.stop;
  // The PAN travels in a header, as the registrar's own page sends it. Headers are never logged or echoed.
  const res = await fetchWithTimeout(KFIN_LOOKUP, { method: "GET", headers: { Accept: "application/json", reqparam: pan, client_id: picked.issue.id } });
  if (!res.ok) {
    await res.body?.cancel().catch(() => undefined);
    throw new Error(`KFintech lookup HTTP ${res.status}`);
  }
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new Error("KFintech returned an unexpected answer");
  }
  return { ...parseKfintech(data, reg), issue: picked.fresh ? picked.issue : null };
}

// ---------------------------------------------------------------------------
// Dispatcher
// ---------------------------------------------------------------------------
/** Whether this driver is looked up by the server, given the registrar switches. */
export function isAutomatic(driver: string | null | undefined, switchedOn = false): boolean {
  const d = (driver ?? "").toLowerCase();
  return AUTO_DRIVERS.has(d) || (SWITCHED_DRIVERS.has(d) && switchedOn);
}

/** Error text that is safe to store and show: a short fixed-form sentence, with anything that looks like a PAN removed. */
export function safeErrorMessage(e: unknown): string {
  const text = e instanceof Error ? (e.name === "AbortError" || e.name === "TimeoutError" ? "The registrar did not answer in time" : e.message) : "The lookup could not be completed";
  return text.replace(/[A-Za-z]{5}[0-9]{4}[A-Za-z]/g, "[PAN]").replace(/\s+/g, " ").slice(0, 160) || "The lookup could not be completed";
}

export async function checkAllotment(driver: string | null | undefined, ipoName: string, pan: string, reg: RegistrarInfo | null, opts: CheckOptions = {}): Promise<AllotmentResult> {
  const d = (driver ?? "").toLowerCase();
  try {
    if (d === "mufg" || d === "linkintime") return await checkMufg(ipoName, pan, reg, opts);
    if (d === "bigshare") return await checkBigshare(ipoName, pan, reg, opts);
    if (d === "kfintech" && opts.switchedOn) return await checkKfintech(ipoName, pan, reg, opts);
  } catch (e) {
    return blank("error", safeErrorMessage(e), reg);
  }
  return blank("manual", `${reg?.name ?? "This registrar"} requires a manual check (CAPTCHA-protected)`, reg);
}
