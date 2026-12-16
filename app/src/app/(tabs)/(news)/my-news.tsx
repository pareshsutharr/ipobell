// "My news": choose the topics to follow and whether to be told about new stories on them.
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Platform, ScrollView, StyleSheet, Switch, View } from "react-native";

import { Button, Card, PressableScale, Screen, Text } from "@/components/ui";
import { EMPTY_PREFS, PrefsError, prefsFailureText, toggleTopic, useNewsPrefs, useSaveNewsPrefs, type NewsPrefs } from "@/features/news/prefs";
import { NEWS_CHIPS, topicLabel } from "@/features/news/topics";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { track } from "@/lib/analytics";
import { useUserId } from "@/lib/auth/hooks";
import { useT } from "@/lib/i18n";
import { registerDeviceForPush, requestPushPermission } from "@/lib/notifications/push";
import { webPushProblem } from "@/lib/notifications/webPush";
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function MyNewsScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const userId = useUserId();
  const saved = useNewsPrefs();
  const save = useSaveNewsPrefs();
  // What the person has just tapped, shown at once while it is being saved; otherwise what the account holds.
  const [pending, setPending] = useState<NewsPrefs | null>(null);
  const draft = pending ?? saved.data ?? EMPTY_PREFS;
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);

  const store = async (next: NewsPrefs) => {
    setPending(next);
    setNote(null);
    try {
      await save.mutateAsync(next);
    } catch (e) {
      setPending(null); // show what is really saved
      setNote({ text: prefsFailureText(e instanceof PrefsError ? e.kind : "failed", t), bad: true });
    }
  };

  const onTopic = (key: string) => {
    const topics = toggleTopic(draft.topics, key);
    void store({ topics, notify: draft.notify && topics.length > 0 });
  };

  const onNotify = async (on: boolean) => {
    if (!on) return void store({ ...draft, notify: false });
    if (draft.topics.length === 0) return setNote({ text: t("news.my.needTopic"), bad: true });
    const web = Platform.OS === "web";
    if (web && webPushProblem()) {
      // This browser cannot get alerts (iPhone outside the installed app, an old browser): keep the choice on the
      // account, where the Android app, and this browser once it can, use it.
      await store({ ...draft, notify: true });
      return setNote({ text: webPushProblem() === "ios-install" ? t("news.my.savedIos") : t("news.my.savedNoBrowser"), bad: false });
    }
    const allowed = await requestPushPermission();
    if (!allowed) {
      return setNote({
        text: web
          ? t("news.my.blockedWeb")
          : t("news.my.blockedApp"),
        bad: true,
      });
    }
    if (userId) void registerDeviceForPush(userId).catch(() => undefined);
    await store({ ...draft, notify: true });
    track("news_alerts_on", { topics: draft.topics.length });
  };

  return (
    <Screen>
      <PageHeader title={t("news.my.title")} subtitle={t("news.my.subtitle")} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.lg }}>
        <Card style={styles.switchRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="title">{t("news.my.notify")}</Text>
            <Text variant="caption" color="textMuted">
              {t("news.my.notifyHint")}
            </Text>
          </View>
          <Switch value={draft.notify} onValueChange={(v) => void onNotify(v)} accessibilityLabel={t("news.my.notify")} testID="news-notify" />
        </Card>

        {note ? (
          <Text variant="bodySm" color={note.bad ? "loss" : "textMuted"} accessibilityLiveRegion="polite">
            {note.text}
          </Text>
        ) : null}

        <View style={{ gap: 8 }}>
          <Text variant="overline" color="textFaint">
            {t("news.my.topics")}
          </Text>
          <Card padding={0}>
            {NEWS_CHIPS.map((c, i) => {
              const on = draft.topics.includes(c.key);
              const name = topicLabel(c.key, t);
              return (
                <PressableScale
                  key={c.key}
                  onPress={() => onTopic(c.key)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={name}
                  scaleTo={0.99}
                  testID={`news-topic-${c.key}`}
                  style={[styles.row, i < NEWS_CHIPS.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}
                >
                  <Text variant={on ? "title" : "body"} style={{ flex: 1 }}>
                    {name}
                  </Text>
                  <Ionicons name={on ? "checkbox" : "square-outline"} size={22} color={on ? colors.gain : colors.textFaint} />
                </PressableScale>
              );
            })}
          </Card>
        </View>

        {draft.topics.length ? <Button title={t("news.my.clearAll")} variant="secondary" onPress={() => void store(EMPTY_PREFS)} testID="news-clear" /> : null}

        <Text variant="caption" color="textFaint">
          {t("news.my.footer")}
        </Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 13 },
});
