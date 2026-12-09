// The switch for the monthly reminder.
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { Switch, View } from "react-native";

import { Card, Text } from "@/components/ui";
import { REMINDER_DAY, REMINDER_HOUR, reminderAvailable, reminderIsOn, turnReminderOff, turnReminderOn } from "@/features/business/reminder";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function ReminderCard() {
  const { colors } = useTheme();
  const [on, setOn] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    void reminderIsOn()
      .then(setOn)
      .catch(() => undefined);
  }, []);

  const change = (next: boolean) => {
    setProblem(null);
    setOn(next);
    void (next ? turnReminderOn() : turnReminderOff().then(() => true))
      .then((ok) => {
        if (ok) return;
        setOn(false);
        setProblem("Notifications are blocked for this app. Allow them in your phone's settings.");
      })
      .catch(() => {
        setOn(!next);
        setProblem("Could not change the reminder. Please try again.");
      });
  };

  return (
    <Card style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Ionicons name="notifications-outline" size={20} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text variant="title">Monthly reminder</Text>
          <Text variant="caption" color="textMuted">
            On the {REMINDER_DAY}th of every month at {REMINDER_HOUR}:00
          </Text>
        </View>
        <Switch value={on} onValueChange={change} disabled={!reminderAvailable} accessibilityLabel="Monthly reminder" />
      </View>
      {!reminderAvailable ? (
        <Text variant="caption" color="textFaint">
          Works in the installed app, not in Expo Go.
        </Text>
      ) : null}
      {problem ? (
        <Text variant="caption" color="loss">
          {problem}
        </Text>
      ) : null}
    </Card>
  );
}
