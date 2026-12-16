import { router } from "expo-router";
import React from "react";
import { StyleSheet, View } from "react-native";

import { Button, IconButton } from "@/components/ui";
import { canInvestNow } from "@/features/ipos/brokers";
import { useNowMinute } from "@/features/ipos/components/CountdownStrip";
import { INVEST_GREEN } from "@/features/ipos/components/IpoCard";
import { openUrl, shareIpo } from "@/features/ipos/components/detail/helpers";
import { useInvestNow } from "@/features/ipos/useInvestNow";
import type { Ipo } from "@/features/ipos/types";
import { track } from "@/lib/analytics";
import { useT } from "@/lib/i18n";
import { daysUntil } from "@/lib/format";
import { useTheme } from "@/lib/theme/ThemeProvider";

/** Sticky bottom bar: one dark CTA + share. The tab bar below owns the safe-area inset. */
export function ActionBar({ ipo }: { ipo: Ipo }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const closed = ipo.close_date ? (daysUntil(ipo.close_date) ?? 1) <= 0 : false;
  const showAllotment = closed || ipo.status === "closed" || ipo.status === "listed";
  // While bids can be placed: "Invest now" opens the person's saved broker, or the list of brokers the first time.
  // The app opens the broker; it never places an order itself.
  const canApply = canInvestNow(ipo, useNowMinute());
  const { label, saved, invest, chooseBroker } = useInvestNow({ slug: ipo.slug, name: ipo.display_name ?? ipo.name });

  // Allotment is checked inside the app: the check screen opens with this IPO already chosen, and the person picks
  // the PANs. Only an IPO that listed more than 30 days ago is not offered on that screen, so for those the
  // registrar's page is opened as before. (The registrar's page stays linked in the Registrar section.)
  const checkAllotment = () => {
    const inApp = (daysUntil(ipo.listing_date) ?? 0) >= -30;
    const url = ipo.registrar?.status_page || ipo.registrar?.website;
    track("allotment_check", { slug: ipo.slug, name: ipo.display_name ?? ipo.name, registrar: ipo.registrar?.name ?? undefined, where: inApp || !url ? "app" : "registrar" });
    if (inApp) router.push({ pathname: "/applications/add", params: { slug: ipo.slug } });
    else if (url) openUrl(url);
    else router.navigate("/allotment");
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }]}>
      {canApply ? (
        <>
          <Button title={label} icon="flash" variant="dark" onPress={invest} style={{ flex: 1, backgroundColor: INVEST_GREEN.to }} textColor={INVEST_GREEN.ink} fullWidth testID="ipo-apply" />
          {saved ? <IconButton icon="swap-horizontal-outline" accessibilityLabel={t("ipoDetail.bar.changeBroker")} onPress={chooseBroker} /> : null}
        </>
      ) : showAllotment ? (
        <Button title={t("ipoDetail.bar.checkAllotment")} variant="dark" onPress={checkAllotment} style={{ flex: 1 }} fullWidth />
      ) : (
        <Button title={t("ipoDetail.bar.watchAlerts")} variant="dark" onPress={() => router.push("/notifications")} style={{ flex: 1 }} fullWidth />
      )}
      <IconButton icon="git-compare-outline" accessibilityLabel={t("ipoDetail.bar.compare")} onPress={() => router.push({ pathname: "/compare", params: { slugs: ipo.slug } })} />
      <IconButton icon="share-social-outline" accessibilityLabel={t("ipoDetail.share")} onPress={() => shareIpo(ipo, t)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", alignItems: "center", gap: 6, borderTopWidth: StyleSheet.hairlineWidth },
});
