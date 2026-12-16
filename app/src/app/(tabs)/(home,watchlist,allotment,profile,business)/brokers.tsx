// "Invest through your broker": the preferred broker first, then the person's saved broker, then brokers A to Z. Tapping one remembers it on
// this phone and opens its app if installed, otherwise its website.
// Every broker is shown with its logo. Whether its app is on the phone (read from the phone) decides the small
// "Opens the app" / "Opens the website" line.
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { Button, Card, PressableScale, Screen, Text } from "@/components/ui";
import { useBrokerChoice, useSavedBroker } from "@/features/ipos/brokerChoice";
import { brokerLogo } from "@/features/ipos/brokerLogos";
import { installedIcon } from "@/features/ipos/brokerOpen";
import { BROKERS, brokersNote, brokersTitle, monogram, orderBrokers, preferredLabel, type Broker } from "@/features/ipos/brokers";
import { openAndTrack } from "@/features/ipos/useInvestNow";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

async function loadIcons(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await Promise.all(
    BROKERS.map(async (b) => {
      const icon = await installedIcon(b);
      if (icon) out[b.id] = icon;
    }),
  );
  return out;
}

export default function BrokersScreen() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const params = useLocalSearchParams<{ name?: string; slug?: string }>();
  const ipoName = typeof params.name === "string" && params.name.trim() ? params.name.trim().slice(0, 80) : null;
  const { data: icons } = useQuery({ queryKey: ["broker-icons"], queryFn: loadIcons, staleTime: 5 * 60 * 1000, retry: 0 });
  const [failed, setFailed] = useState<string | null>(null);
  const saved = useSavedBroker();
  const save = useBrokerChoice((s) => s.save);
  const forget = useBrokerChoice((s) => s.forget);

  const open = async (b: Broker) => {
    setFailed(null);
    save(b.id); // remembered on this phone, so next time "Invest now" opens it directly
    const how = await openAndTrack(b, typeof params.slug === "string" ? params.slug : undefined);
    if (how === "failed") setFailed(t("shell.brokers.failed", { name: b.name }));
  };

  return (
    <Screen>
      <PageHeader title={brokersTitle(t)} subtitle={ipoName ? t("shell.brokers.toApply", { name: ipoName }) : t("shell.brokers.subtitle")} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.lg }}>
        {failed ? (
          <Card variant="alt">
            <Text variant="bodySm" color="loss">
              {failed}
            </Text>
          </Card>
        ) : null}
        {/* The broker picked last time: one big button, and a way to forget it */}
        {saved ? (
          <Card variant="alt">
            <Text variant="caption" color="textMuted">
              {t("shell.brokers.yours")}
            </Text>
            <View style={styles.yours}>
              {brokerLogo(saved.id) ? (
                <Image source={brokerLogo(saved.id)} style={[styles.logo, { borderRadius: radius.md }]} contentFit="cover" accessibilityLabel={t("shell.brokers.logo", { name: saved.name })} accessibilityIgnoresInvertColors />
              ) : (
                <View style={[styles.logo, { borderRadius: radius.md, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }]}>
                  <Text variant="title" color="textMuted">
                    {monogram(saved.name)}
                  </Text>
                </View>
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="title" numberOfLines={1}>
                  {saved.name}
                </Text>
                <Text variant="caption" color="textMuted">
                  {icons?.[saved.id] ? t("shell.brokers.opensApp") : t("shell.brokers.opensWebsite")} · {t("shell.brokers.savedHere")}
                </Text>
              </View>
            </View>
            <Button title={t("shell.brokers.continueWith", { name: saved.name })} icon="flash" variant="dark" fullWidth onPress={() => void open(saved)} testID="broker-continue" />
            <PressableScale onPress={forget} accessibilityRole="button" accessibilityLabel={t("shell.brokers.forget")} hitSlop={8} style={{ alignSelf: "center", paddingTop: 10 }}>
              <Text variant="caption" color="textMuted" style={{ textDecorationLine: "underline" }}>
                {t("shell.brokers.forget")}
              </Text>
            </PressableScale>
          </Card>
        ) : null}
        <Text variant="label" color="textMuted">
          {saved ? t("shell.brokers.pickAnother") : t("shell.brokers.pick")}
        </Text>
        <View style={styles.grid}>
          {orderBrokers(saved?.id).map((b) => {
            const icon = icons?.[b.id];
            const mine = saved?.id === b.id;
            const how = (
              <View style={styles.how}>
                <Ionicons name={icon ? "phone-portrait-outline" : "globe-outline"} size={12} color={colors.textFaint} />
                <Text variant="caption" color="textFaint">
                  {icon ? t("shell.brokers.opensApp") : t("shell.brokers.opensWebsite")}
                </Text>
              </View>
            );
            const logo = brokerLogo(b.id) ? (
              <Image source={brokerLogo(b.id)} style={[styles.logo, { borderRadius: radius.md }]} contentFit="cover" accessibilityLabel={t("shell.brokers.logo", { name: b.name })} accessibilityIgnoresInvertColors />
            ) : (
              <View style={[styles.logo, { borderRadius: radius.md, backgroundColor: colors.surfaceAlt, alignItems: "center", justifyContent: "center" }]}>
                <Text variant="title" color="textMuted">
                  {monogram(b.name)}
                </Text>
              </View>
            );
            const label = [t("shell.brokers.open", { name: b.name }), b.preferred ? t("shell.brokers.preferredA11y") : null, mine ? t("shell.brokers.yourBrokerA11y") : null].filter(Boolean).join(", ");
            // The preferred broker: one full-width row, logo on the left, name on the right, no border.
            if (b.preferred) {
              return (
                <PressableScale key={b.id} onPress={() => void open(b)} accessibilityRole="link" accessibilityLabel={label} testID={`broker-${b.id}`} style={[styles.wide, { borderRadius: radius.md, backgroundColor: colors.surface }]}>
                  {logo}
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <Text variant="title" numberOfLines={1}>
                      {b.name}
                    </Text>
                    <View style={[styles.badge, { backgroundColor: colors.brandSoft, borderRadius: radius.md }]} testID="broker-preferred">
                      <Ionicons name="star" size={10} color={colors.brand} />
                      <Text variant="caption" style={{ fontSize: 10, lineHeight: 14 }}>
                        {preferredLabel(t)}
                      </Text>
                    </View>
                    {how}
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
                </PressableScale>
              );
            }
            return (
              <PressableScale key={b.id} onPress={() => void open(b)} accessibilityRole="link" accessibilityLabel={label} testID={`broker-${b.id}`} style={[styles.tile, { borderColor: mine ? colors.gain : colors.border, borderWidth: mine ? 1.5 : StyleSheet.hairlineWidth, borderRadius: radius.md, backgroundColor: colors.surface }]}>
                {logo}
                <Text variant="label" align="center" numberOfLines={2}>
                  {b.name}
                </Text>
                {how}
              </PressableScale>
            );
          })}
        </View>
        <Text variant="caption" color="textFaint" style={{ lineHeight: 17 }}>
          {brokersNote(t)}
        </Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { width: "31%", flexGrow: 1, minWidth: 100, alignItems: "center", gap: 8, paddingVertical: 14, paddingHorizontal: 8, borderWidth: StyleSheet.hairlineWidth },
  logo: { width: 52, height: 52 },
  yours: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8, marginBottom: 12 },
  wide: { width: "100%", flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 12 },
  badge: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 3, paddingHorizontal: 6, paddingVertical: 2 },
  how: { flexDirection: "row", alignItems: "center", gap: 4 },
});
