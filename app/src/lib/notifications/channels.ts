import { Platform } from "react-native";

import type { TranslationKey } from "@/lib/i18n";
import { Notifications } from "@/lib/notifications/native";
import { say } from "@/lib/wording";

const { AndroidImportance } = Notifications;

// Must match CHANNEL_FOR_TYPE in supabase/functions/_shared/notify.ts
export const CHANNELS = [
  { id: "default", name: "General", description: "App updates and other alerts", importance: AndroidImportance.DEFAULT },
  { id: "new_ipo", name: "New IPOs", description: "A new IPO is announced", importance: AndroidImportance.DEFAULT },
  { id: "reminders", name: "Open & close reminders", description: "IPO opens today, closes today, closing soon", importance: AndroidImportance.HIGH },
  { id: "allotment", name: "Allotment, refund & demat", description: "Allotment status, refunds and demat credit", importance: AndroidImportance.HIGH },
  { id: "listing", name: "Listing", description: "Listing day reminders and listing results", importance: AndroidImportance.HIGH },
  { id: "subscription", name: "Subscription milestones", description: "Retail / NII / QIB subscription crosses 1x, 2x, 5x, 10x…", importance: AndroidImportance.DEFAULT },
  { id: "gmp", name: "Expected Premium alerts", description: "Expected Premium moves on watchlisted IPOs", importance: AndroidImportance.DEFAULT },
] as const;

/** Channel names as Android shows them in the phone's settings, in the app's language when the channels are set up. */
function channelText(id: string, field: "name" | "description", english: string): string {
  const text = say(`shell.channel.${id}.${field}` as TranslationKey);
  return text || english;
}

export async function setupNotificationChannels(accentColor: string) {
  if (Platform.OS !== "android") return;
  await Promise.all(
    CHANNELS.map((c) =>
      Notifications.setNotificationChannelAsync(c.id, {
        name: channelText(c.id, "name", c.name),
        description: channelText(c.id, "description", c.description),
        importance: c.importance,
        lightColor: accentColor,
        vibrationPattern: [0, 120, 80, 120],
        showBadge: true,
        enableVibrate: true,
      }),
    ),
  );
}
