// Matching a registrar's own list of issues (id and name) to our IPOs, for registrars whose allotment lookup
// needs a stored issue id (KFintech). Pure: no database, no network. No PAN is involved anywhere in this.
import { type Issue, matchIssue } from "./registrars.ts";

export const MAX_ISSUES = 5000;
const ID = /^[A-Za-z0-9_-]{1,40}$/;

/** The list as sent by the importer: [{ id, name }]. Entries that cannot be used are dropped. null = not a list. */
export function parseIssueList(raw: unknown): Issue[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_ISSUES) return null;
  const seen = new Set<string>();
  const out: Issue[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const id = typeof r.id === "string" ? r.id.trim() : typeof r.id === "number" && Number.isSafeInteger(r.id) ? String(r.id) : "";
    const name = typeof r.name === "string" ? r.name.replace(/\s+/g, " ").trim() : "";
    if (!ID.test(id) || !name || name.length > 200) continue;
    const key = `${id}\u0000${name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id, name });
  }
  return out;
}

export interface IpoToMatch {
  id: string;
  name: string;
  /** The issue id already stored for this IPO, if any. */
  storedId: string | null;
}

export interface ImportPlan {
  /** New ids to store: a clear match, and nothing stored yet. */
  store: { ipoId: string; ipoName: string; issue: Issue }[];
  /** Already stored with the same id. */
  unchanged: { ipoId: string; ipoName: string }[];
  /** A different id is already stored. Left as it is: an id entered by the team is never overwritten. */
  conflicts: { ipoId: string; ipoName: string; storedId: string; listedId: string }[];
  /** Two entries of the list look alike for this IPO. Nothing is stored; the team decides. */
  unclear: { ipoId: string; ipoName: string }[];
  /** Not on the registrar's list (yet). */
  notListed: { ipoId: string; ipoName: string }[];
}

/**
 * Decide what to store. An id is stored only on a clear match (the same name once noise words are removed, or
 * one clear leader). Two IPOs of ours are never given the same id: if that would happen, neither is stored.
 */
export function planImport(issues: Issue[], ipos: IpoToMatch[]): ImportPlan {
  const plan: ImportPlan = { store: [], unchanged: [], conflicts: [], unclear: [], notListed: [] };
  const wanted: { ipo: IpoToMatch; issue: Issue }[] = [];
  for (const ipo of ipos) {
    const m = matchIssue(ipo.name, issues);
    const tag = { ipoId: ipo.id, ipoName: ipo.name };
    if (m.kind === "none") plan.notListed.push(tag);
    else if (m.kind === "ambiguous") plan.unclear.push(tag);
    else if (ipo.storedId === m.issue.id) plan.unchanged.push(tag);
    else if (ipo.storedId) plan.conflicts.push({ ...tag, storedId: ipo.storedId, listedId: m.issue.id });
    else wanted.push({ ipo, issue: m.issue });
  }
  const taken = new Map<string, number>();
  for (const w of wanted) taken.set(w.issue.id, (taken.get(w.issue.id) ?? 0) + 1);
  const inUse = new Set(ipos.map((i) => i.storedId).filter((x): x is string => Boolean(x)));
  for (const w of wanted) {
    const tag = { ipoId: w.ipo.id, ipoName: w.ipo.name };
    if ((taken.get(w.issue.id) ?? 0) > 1 || inUse.has(w.issue.id)) plan.unclear.push(tag);
    else plan.store.push({ ...tag, issue: w.issue });
  }
  return plan;
}
