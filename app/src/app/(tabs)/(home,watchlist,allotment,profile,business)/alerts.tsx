// Notifications: the list behind the bell at the top of the IPO list. Newest first; a tap opens what the alert is
// about (the IPO, the allotment page, the news). The gear at the top opens the settings where alerts are chosen.
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback } from "react";
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";

import { EmptyState, IconButton, ListSkeleton, PressableScale, Screen, Text } from "@/components/ui";
import { alertIcon, useAlerts, useMarkAlertsSeen, type AlertItem } from "@/features/alerts/hooks";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { track } from "@/lib/analytics";
import { timeAgo } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { routeForNotificationData } from "@/lib/notifications/push";
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function AlertsScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const alerts = useAlerts();
  const markSeen = useMarkAlertsSeen();

  // opening the list (and leaving it) marks everything in it as read
  useFocusEffect(
    useCallback(() => {
      return () => markSeen();
    }, [markSeen]),
  );

  const open = useCallback((a: AlertItem) => {
    track("alert_open", { type: a.type, slug: a.ipo_slug ?? undefined });
    const href = routeForNotificationData({ ...a.data, type: a.type, slug: a.ipo_slug ?? a.data.slug });
    if (href) router.push(href);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: AlertItem }) => (
      <PressableScale onPress={() => open(item)} accessibilityRole="button" accessibilityLabel={`${item.title}. ${item.body}`} style={[styles.row, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]}>
        <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name={alertIcon(item.type)} size={18} color={colors.primary} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="title" numberOfLines={2}>
            {item.title}
          </Text>
          <Text variant="bodySm" color="textMuted" numberOfLines={3} style={{ marginTop: 2 }}>
            {item.body}
          </Text>
          <Text variant="caption" color="textFaint" style={{ marginTop: 4 }}>
            {timeAgo(item.sent_at)}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
      </PressableScale>
    ),
    [colors, spacing, open],
  );

  const settings = <IconButton icon="settings-outline" accessibilityLabel={t("shell.alerts.choose")} onPress={() => router.push("/notifications")} />;
  const empty = (
    <EmptyState
      icon="notifications-outline"
      title={t("shell.alerts.emptyTitle")}
      message={t("shell.alerts.emptyMessage")}
      actionLabel={t("shell.alerts.choose")}
      onAction={() => router.push("/notifications")}
    />
  );

  return (
    <Screen>
      <PageHeader title={t("shell.common.notifications")} subtitle={t("shell.alerts.last30")} right={settings} />
      {alerts.isLoading ? (
        <ListSkeleton count={5} />
      ) : (
        <FlatList
          data={alerts.data ?? []}
          renderItem={renderItem}
          // redraw the time lines ("5 minutes ago") when the language changes
          extraData={t}
          keyExtractor={(a) => a.id}
          // If the list cannot be loaded, the page still explains itself instead of showing an error.
          ListEmptyComponent={empty}
          refreshControl={<RefreshControl refreshing={alerts.isRefetching} onRefresh={() => void alerts.refetch()} tintColor={colors.primary} colors={[colors.primary]} progressBackgroundColor={colors.surface} />}
          contentContainerStyle={{ paddingBottom: 32, flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  icon: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
});
