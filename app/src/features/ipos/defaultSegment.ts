// Which IPO tab the home screen opens on when the person has not chosen one.
// Open first; if nothing is open, Upcoming; then Closed (awaiting allotment or listing); then Listed.
import type { IpoStatus } from "@/features/ipos/types";

export const SEGMENT_ORDER: IpoStatus[] = ["open", "upcoming", "closed", "listed"];

/** How many IPOs each tab has. `undefined` = still loading. */
export type SegmentCounts = Partial<Record<IpoStatus, number | undefined>>;

/**
 * The first tab, in order, that has something to show. A tab that is still loading counts as "may have
 * something", so the screen waits on it instead of jumping past it and back. If every tab is empty: Open.
 */
export function defaultSegment(counts: SegmentCounts): IpoStatus {
  for (const s of SEGMENT_ORDER) {
    const n = counts[s];
    if (n === undefined || n > 0) return s;
  }
  return "open";
}
