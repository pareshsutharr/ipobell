// Reading and saving the financial tracker's quarters (public.business_quarters). A user sees only their own rows.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { sanitizeEntries, withEntry, withoutEntry, type QuarterEntry, type QuarterRef } from "@/features/business/tracker";
import { useUserId } from "@/lib/auth/hooks";
import { supabase } from "@/lib/supabase";

export type TrackerFailure = "not_set_up" | "signed_out" | "offline" | "failed";

export const TRACKER_FAILURE_TEXT: Record<TrackerFailure, string> = {
  not_set_up: "The tracker is being set up on our side. Please try again later.",
  signed_out: "Please sign in again to save your figures.",
  offline: "No internet connection. Your figures were not saved; try again when you are online.",
  failed: "Could not save your figures. Please try again.",
};

interface ServerError {
  message?: string;
  code?: string;
  status?: number | string;
}

export function classifyTrackerError(e: unknown): TrackerFailure {
  const err = (e ?? {}) as ServerError;
  const msg = String(err.message ?? "");
  if (err.code === "PGRST205" || err.code === "42P01" || /business_quarters.*schema cache|schema cache.*business_quarters|relation .*business_quarters.* does not exist/i.test(msg)) return "not_set_up";
  if (/JWT|not authenticated/i.test(msg) || String(err.status ?? "") === "401" || err.code === "42501") return "signed_out";
  if (/network request failed|failed to fetch|timeout/i.test(msg)) return "offline";
  return "failed";
}

export class TrackerError extends Error {
  reason: TrackerFailure;
  constructor(reason: TrackerFailure) {
    super(reason);
    this.reason = reason;
  }
}

const COLUMNS = "fy, quarter, revenue, pat, ebitda, net_worth, debt";

/** The user's quarters, oldest first. */
export async function fetchQuarters(): Promise<QuarterEntry[]> {
  const { data, error } = await supabase.from("business_quarters").select(COLUMNS).order("fy").order("quarter").limit(200);
  if (error) throw new TrackerError(classifyTrackerError(error));
  return sanitizeEntries(data);
}

export function quarterRow(userId: string, e: QuarterEntry) {
  return { user_id: userId, fy: e.fy, quarter: e.quarter, revenue: e.revenue, pat: e.pat, ebitda: e.ebitda, net_worth: e.netWorth, debt: e.debt };
}

export async function saveQuarter(userId: string, entry: QuarterEntry): Promise<void> {
  const { error } = await supabase.from("business_quarters").upsert(quarterRow(userId, entry), { onConflict: "user_id,fy,quarter" });
  if (error) throw new TrackerError(classifyTrackerError(error));
}

export async function deleteQuarter(userId: string, q: QuarterRef): Promise<void> {
  const { error } = await supabase.from("business_quarters").delete().eq("user_id", userId).eq("fy", q.fy).eq("quarter", q.quarter);
  if (error) throw new TrackerError(classifyTrackerError(error));
}

export const trackerKey = (userId: string | null) => ["business-quarters", userId] as const;

export function useQuarters() {
  const userId = useUserId();
  return useQuery({ queryKey: trackerKey(userId), queryFn: fetchQuarters, enabled: Boolean(userId), staleTime: 5 * 60 * 1000, retry: false });
}

export function useSaveQuarter() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (entry: QuarterEntry) => {
      if (!userId) throw new TrackerError("signed_out");
      await saveQuarter(userId, entry);
      return entry;
    },
    onSuccess: (entry) => qc.setQueryData<QuarterEntry[]>(trackerKey(userId), (prev) => withEntry(prev ?? [], entry)),
  });
}

export function useDeleteQuarter() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (q: QuarterRef) => {
      if (!userId) throw new TrackerError("signed_out");
      await deleteQuarter(userId, q);
      return q;
    },
    onSuccess: (q) => qc.setQueryData<QuarterEntry[]>(trackerKey(userId), (prev) => withoutEntry(prev ?? [], q)),
  });
}
