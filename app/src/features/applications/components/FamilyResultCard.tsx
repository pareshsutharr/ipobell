// One family member's allotment result for one IPO.
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";

import { Button, Card, Text } from "@/components/ui";
import { isWin } from "@/features/applications/celebration";
import { ConfettiRain } from "@/features/applications/components/ConfettiRain";
import { relationLabel, resultMessage, sharesLine, statusLook, type FamilyResult, type StatusTone } from "@/features/applications/family";
import { maskPan } from "@/features/applications/pan";
import { timeAgo } from "@/lib/format";
import { useLanguage, useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

interface Props {
  result: FamilyResult;
  ipoName: string;
  registrarName: string | null;
  /** The IPO's allotment date (yyyy-mm-dd), for wording the result in languages other than English. */
  allotmentDate?: string | null;
  /** Ask the registrar again for this person. */
  onRetry?: () => void;
  retrying?: boolean;
  /** Open the registrar's own page for this person (the assisted check). */
  onOpenRegistrar?: () => void;
}

export function FamilyResultCard({ result, ipoName, registrarName, allotmentDate = null, onRetry, retrying, onOpenRegistrar }: Props) {
  const { colors } = useTheme();
  const t = useT();
  const lang = useLanguage((s) => s.lang);
  const look = statusLook(result.status, t);
  const tone: Record<StatusTone, { fg: string; bg: string }> = {
    gain: { fg: colors.gain, bg: colors.gainSoft },
    loss: { fg: colors.loss, bg: colors.lossSoft },
    warning: { fg: colors.warning, bg: colors.warningSoft },
    brand: { fg: colors.brand, bg: colors.brandSoft },
    neutral: { fg: colors.textMuted, bg: colors.surfaceAlt },
  };
  const c = tone[look.tone];
  const relation = relationLabel(result.relation, t);
  const shares = sharesLine(result.status, result.sharesAllotted, result.sharesApplied, t);
  // The server words its message in English; in another language the same sentence is built here.
  const message = lang === "en" ? result.message : resultMessage(result, { registrarName, allotmentDate }, t);
  const showRetry = Boolean(onRetry) && result.canRetry;
  const showRegistrar = Boolean(onOpenRegistrar) && (result.status === "manual" || result.status === "lookup_failed");

  return (
    <Card padding={14} style={{ gap: 10, overflow: "hidden" }}>
      {/* party confetti, only in the box of someone who was allotted */}
      {isWin(result.status) ? <ConfettiRain seed={result.panId} /> : null}
      <View style={styles.top}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="title" numberOfLines={1}>
            {result.label}
          </Text>
          <Text variant="caption" color="textMuted" numberOfLines={1} numeric>
            {relation && relation !== result.label ? `${relation} · ` : ""}
            {maskPan(result.panLast4)}
          </Text>
        </View>
        <View style={[styles.pill, { backgroundColor: c.bg }]} accessible accessibilityLabel={t("allotment.card.statusA11y", { status: look.label })}>
          <Ionicons name={look.icon} size={14} color={c.fg} />
          <Text variant="caption" color={c.fg} weight="bold" numberOfLines={1}>
            {look.label}
          </Text>
        </View>
      </View>

      {shares ? (
        <Text variant="numSm" color={c.fg} numeric>
          {shares}
        </Text>
      ) : null}
      <Text variant="bodySm" color="textMuted" style={{ lineHeight: 19 }}>
        {message}
      </Text>

      <Text variant="caption" color="textFaint" numberOfLines={2}>
        {ipoName}
        {registrarName ? ` · ${registrarName}` : ""}
        {result.lastCheckedAt ? ` · ${t("allotment.checkedAgo", { ago: timeAgo(result.lastCheckedAt) })}` : ""}
      </Text>

      {showRetry || showRegistrar ? (
        <View style={styles.actions}>
          {showRetry ? <Button title={result.retryAfterSeconds ? t("allotment.card.retryIn", { n: result.retryAfterSeconds }) : t("allotment.card.checkAgain")} size="sm" variant="secondary" icon="refresh" loading={retrying} disabled={retrying || Boolean(result.retryAfterSeconds)} onPress={onRetry} /> : null}
          {showRegistrar ? <Button title={registrarName ? t("allotment.card.openNamed", { registrar: registrarName }) : t("allotment.card.openRegistrar")} size="sm" variant={result.status === "manual" ? "dark" : "secondary"} icon="open-outline" onPress={onOpenRegistrar} /> : null}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 9, height: 26, borderRadius: 13, maxWidth: "58%" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
