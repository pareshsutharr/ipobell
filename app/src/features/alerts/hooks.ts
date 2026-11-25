// The notification list behind the bell at the top of the IPO list: the alerts of the last 30 days that the
// signed-in person could have received (general alerts, plus their own allotment and my-news alerts). The server
// function my_notifications() returns them; nothing is written from here.
// "Unread" is kept on this phone only: the time the list was last opened.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { useUserId } from "@/lib/auth/hooks";
import { supabase } from "@/lib/supabase";

export interface AlertItem {
  id: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  sent_at: string;
  ipo_slug: string | null;
}

const SEEN_KEY = "ipobell.alerts.seen.v1";
const alertsKey = (userId: string | null) => ["alerts", userId] as const;
const seenKey = ["alerts-seen"] as const;

export function useAlerts() {
  const userId = useUserId();
  return useQuery({
    queryKey: alertsKey(userId),
    enabled: Boolean(userId),
    staleTime: 60 * 1000,
    queryFn: async (): Promise<AlertItem[]> => {
      const { data, error } = await supabase.rpc("my_notifications", { p_limit: 60 });
      if (error) throw error;
      return (data ?? []) as AlertItem[];
    },
  });
}

/** How many alerts are newer than the last time the list was opened. */
export function countUnread(items: Pick<AlertItem, "sent_at">[] | undefined, seenAtMs: number): number {
  return (items ?? []).filter((a) => Date.parse(a.sent_at) > seenAtMs).length;
}

export function useUnreadAlerts(): number {
  const alerts = useAlerts();
  const seen = useQuery({
    queryKey: seenKey,
    staleTime: Infinity,
    queryFn: async () => Number((await AsyncStorage.getItem(SEEN_KEY).catch(() => null)) ?? 0) || 0,
  });
  if (seen.data === undefined) return 0;
  return countUnread(alerts.data, seen.data);
}

/** Call when the list is opened: everything in it now counts as read. */
export function useMarkAlertsSeen() {
  const qc = useQueryClient();
  return useCallback(() => {
    const now = Date.now();
    qc.setQueryData(seenKey, now);
    AsyncStorage.setItem(SEEN_KEY, String(now)).catch(() => undefined);
  }, [qc]);
}

/** The icon for each kind of alert. */
export function alertIcon(type: string): "calendar-outline" | "hourglass-outline" | "ribbon-outline" | "trending-up-outline" | "stats-chart-outline" | "newspaper-outline" | "sparkles-outline" | "notifications-outline" {
  switch (type) {
    case "new_ipo":
      return "sparkles-outline";
    case "opens_today":
      return "calendar-outline";
    case "closes_today":
    case "closing_soon":
      return "hourglass-outline";
    case "allotment":
    case "allotment_tomorrow":
    case "allotment_result":
    case "refund":
    case "demat_credit":
      return "ribbon-outline";
    case "listing_today":
    case "listing_tomorrow":
    case "listed":
      return "trending-up-outline";
    case "subscription_milestone":
    case "gmp_change":
      return "stats-chart-outline";
    case "news":
      return "newspaper-outline";
    default:
      return "notifications-outline";
  }
}
