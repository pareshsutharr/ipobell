// The switch for the monthly reminder.
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { Switch, View } from "react-native";

import { Card, Text } from "@/components/ui";
import { REMINDER_DAY, REMINDER_HOUR, reminderAvailable, reminderIsOn, turnReminderOff, turnReminderOn } from "@/features/business/reminder";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function ReminderCard() {
  const { colors } = useTheme();
  const t = useT();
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
    void (next ? turnReminderOn(t) : turnReminderOff().then(() => true))
      .then((ok) => {
        if (ok) return;
        setOn(false);
        setProblem(t("myBusiness.reminder.blocked"));
      })
      .catch(() => {
        setOn(!next);
        setProblem(t("myBusiness.reminder.failed"));
      });
  };

  return (
    <Card style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Ionicons name="notifications-outline" size={20} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text variant="title">{t("myBusiness.reminder.title")}</Text>
          <Text variant="caption" color="textMuted">
            {t("myBusiness.reminder.when", { day: REMINDER_DAY, hour: REMINDER_HOUR })}
          </Text>
        </View>
        <Switch value={on} onValueChange={change} disabled={!reminderAvailable} accessibilityLabel={t("myBusiness.reminder.title")} />
      </View>
      {!reminderAvailable ? (
        <Text variant="caption" color="textFaint">
          {t("myBusiness.reminder.expoGo")}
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
