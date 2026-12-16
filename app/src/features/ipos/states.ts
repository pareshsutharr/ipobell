// State-wise view helpers (pure, unit-tested). State is the state of the company's registered office
// (public.ipo_directory.state: entered by the team, else read from the registered office address in the data feed);
// an IPO with neither is "Not specified", never guessed.
import { english } from "@/features/ipos/countdownText";
import type { IpoStatus } from "@/features/ipos/types";
import type { Translate } from "@/lib/i18n";

export const NOT_SPECIFIED = "Not specified";
/** Route parameter used for the "Not specified" group (a state name can never be this). */
export const NOT_SPECIFIED_PARAM = "not-specified";

export interface StateCount {
  /** null = no state entered */
  state: string | null;
  total: number;
  open: number;
  upcoming: number;
  closed: number;
  listed: number;
}

/** The name of a state or sector as stored (never translated), or "Not specified" in the person's language. */
export function stateLabel(state: string | null | undefined, t: Translate = english): string {
  return state && state.trim() ? state : t("ipoList.states.notSpecified");
}

export function stateToParam(state: string | null | undefined): string {
  return state && state.trim() ? state : NOT_SPECIFIED_PARAM;
}

/** Route parameter → state name, or null for the "Not specified" group. */
export function paramToState(param: string | string[] | undefined): string | null {
  const p = Array.isArray(param) ? param[0] : param;
  if (!p || p === NOT_SPECIFIED_PARAM) return null;
  // Decode until stable: the router may or may not have decoded the value already (names never contain "%").
  let out = p;
  for (let i = 0; i < 3; i++) {
    try {
      const next = decodeURIComponent(out);
      if (next === out) break;
      out = next;
    } catch {
      break;
    }
  }
  return out;
}

/** Named states by number of IPOs (most first, then A to Z); the "Not specified" group is returned separately. */
export function splitStateCounts(rows: StateCount[] | undefined): { states: StateCount[]; notSpecified: StateCount | null; totalIpos: number; withState: number } {
  const all = rows ?? [];
  const states = all.filter((r) => r.state && r.total > 0).sort((a, b) => b.total - a.total || (a.state as string).localeCompare(b.state as string));
  const notSpecified = all.find((r) => !r.state && r.total > 0) ?? null;
  const withState = states.reduce((n, r) => n + r.total, 0);
  return { states, notSpecified, totalIpos: withState + (notSpecified?.total ?? 0), withState };
}

/** "3 open · 2 upcoming · 40 listed" — only the non-zero parts, live statuses first. */
export function statusBreakdown(c: Pick<StateCount, IpoStatus>, t: Translate = english): string {
  const parts: string[] = [];
  if (c.open) parts.push(t("ipoList.states.nOpen", { n: c.open }));
  if (c.upcoming) parts.push(t("ipoList.states.nUpcoming", { n: c.upcoming }));
  if (c.closed) parts.push(t("ipoList.states.nClosed", { n: c.closed }));
  if (c.listed) parts.push(t("ipoList.states.nListed", { n: c.listed }));
  return parts.join(" · ");
}

/** The database objects for this feature may not exist yet on an older backend. */
export function isNotSetUpError(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  return Boolean(e && (e.code === "PGRST202" || e.code === "PGRST205" || e.code === "42P01" || e.code === "42883" || /ipo_state_counts|ipo_sector_stats|ipo_directory|schema cache/i.test(e.message ?? "")));
}
