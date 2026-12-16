// A reminder on the phone to add last month's figures. Scheduled on the device itself: nothing is sent to a server.
// Not available inside Expo Go.
import AsyncStorage from "@react-native-async-storage/async-storage";

import { englishT } from "@/features/business/kpi";
import type { Translate } from "@/lib/i18n";
import { isExpoGo, Notifications } from "@/lib/notifications/native";

export const REMINDER_ID = "kpi-monthly-reminder";
export const REMINDER_DAY = 5;
export const REMINDER_HOUR = 10;
const KEY = "ipobell.kpi.reminder.v1";

export const reminderAvailable = !isExpoGo;

export async function reminderIsOn(): Promise<boolean> {
  return (await AsyncStorage.getItem(KEY)) === "on";
}

/** Returns false when the phone does not allow notifications. */
/** The reminder's words are fixed when it is scheduled, in the language chosen then. */
export async function turnReminderOn(t: Translate = englishT): Promise<boolean> {
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return false;
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID).catch(() => undefined);
  await Notifications.scheduleNotificationAsync({
    identifier: REMINDER_ID,
    content: { title: t("myBusiness.reminder.pushTitle"), body: t("myBusiness.reminder.pushBody"), data: { type: "kpi_reminder" } },
    trigger: { type: "monthly" as import("expo-notifications").SchedulableTriggerInputTypes.MONTHLY, day: REMINDER_DAY, hour: REMINDER_HOUR, minute: 0, channelId: "default" },
  });
  await AsyncStorage.setItem(KEY, "on");
  return true;
}

export async function turnReminderOff(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
  if (reminderAvailable) await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
}
