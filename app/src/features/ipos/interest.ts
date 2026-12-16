// Investor interest signal (pure, unit-tested). Totals come from the `ipo_interest` database function, which
// already hides anything below 3 so a number never points at one or two people.
import { english } from "@/features/ipos/countdownText";
import type { Translate } from "@/lib/i18n";

export interface IpoInterest {
  watchers: number | null;
  viewers: number | null;
}

export function parseInterest(raw: unknown): IpoInterest {
  const o = (raw ?? {}) as { watchers?: unknown; viewers_30d?: unknown };
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 3 ? Math.floor(v) : null);
  return { watchers: n(o.watchers), viewers: n(o.viewers_30d) };
}

/** "42" or "1.2k" */
function count(n: number): string {
  return n >= 1000 ? `${(Math.floor(n / 100) / 10).toString().replace(/\.0$/, "")}k` : String(n);
}

/** "42 people watching · 310 people viewed this month", or null when there is nothing to show. */
export function interestLine(i: IpoInterest | null | undefined, t: Translate = english): string | null {
  if (!i) return null;
  const parts: string[] = [];
  if (i.watchers) parts.push(t("ipoList.interest.watching", { n: count(i.watchers) }));
  if (i.viewers) parts.push(t("ipoList.interest.viewed", { n: count(i.viewers) }));
  return parts.length ? parts.join(" · ") : null;
}
