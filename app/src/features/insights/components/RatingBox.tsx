// The team's 1 to 5 star rating. Three sizes: a full coloured box for the IPO page, a slim strip for list rows,
// and bare stars for dark cards.
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";

import { Text } from "@/components/ui/Text";
import { RATING_MAX, ratingMeta, ratingScore, ratingSpoken, ratingTitle, starFill, type Rating } from "@/features/insights/rating";
import { houseViewDisclaimer } from "@/features/insights/verdict";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function RatingStars({ rating, size = 14, color, emptyColor, gap = 2 }: { rating: Rating; size?: number; color: string; emptyColor: string; gap?: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {starFill(rating).map((on, i) => (
        <Ionicons key={i} name="star" size={size} color={on ? color : emptyColor} />
      ))}
    </View>
  );
}

/** Slim strip for an IPO list row. */
export function RatingStrip({ rating, style }: { rating: Rating; style?: object }) {
  const { mode, radius } = useTheme();
  const t = useT();
  const m = ratingMeta(rating, t);
  const fg = mode === "dark" ? m.bright : m.ink;
  return (
    <View accessible accessibilityLabel={ratingSpoken(rating, t)} style={[styles.strip, { borderRadius: radius.sm, backgroundColor: fg + "1F", borderColor: fg + "40" }, style]}>
      <View style={[styles.stripScore, { backgroundColor: m.solid }]}>
        <Text variant="caption" color="#FFFFFF" weight="bold" numeric style={{ fontSize: 12, lineHeight: 16 }}>
          {rating}.0
        </Text>
      </View>
      <RatingStars rating={rating} size={14} color={fg} emptyColor={fg + "40"} />
      <Text variant="caption" color={fg} weight="bold" numberOfLines={1} style={{ flexShrink: 1 }}>
        {m.label}
      </Text>
      <Text variant="caption" color="textFaint" numberOfLines={1} style={{ flex: 1, textAlign: "right", fontSize: 10.5 }}>
        {ratingTitle(t)}
      </Text>
    </View>
  );
}

/** The full box on the IPO page. */
export function RatingBox({ rating, style }: { rating: Rating; style?: object }) {
  const { radius } = useTheme();
  const t = useT();
  const m = ratingMeta(rating, t);
  return (
    <View style={[styles.box, { borderRadius: radius.lg, backgroundColor: m.solid }, style]}>
      {/* two soft circles in the corner, so the box is not a flat block of colour */}
      <View pointerEvents="none" style={[styles.glow, { backgroundColor: "rgba(255,255,255,0.10)", width: 150, height: 150, borderRadius: 75, right: -40, top: -60 }]} />
      <View pointerEvents="none" style={[styles.glow, { backgroundColor: "rgba(255,255,255,0.07)", width: 90, height: 90, borderRadius: 45, right: 50, bottom: -50 }]} />

      <View accessible accessibilityLabel={ratingSpoken(rating, t)} style={styles.boxRow}>
        <View style={[styles.badge, { backgroundColor: m.deep }]}>
          <Text color="#FFFFFF" weight="bold" numeric style={{ fontSize: 30, lineHeight: 36 }}>
            {rating}
          </Text>
          <Text variant="caption" color="rgba(255,255,255,0.75)" numeric style={{ fontSize: 11, lineHeight: 13 }}>
            {t("ipoList.rating.outOf", { max: RATING_MAX })}
          </Text>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
          <Text variant="overline" color="rgba(255,255,255,0.85)">
            {ratingTitle(t)}
          </Text>
          <RatingStars rating={rating} size={24} color="#FFD76A" emptyColor="rgba(255,255,255,0.28)" gap={4} />
          <View style={styles.labelRow}>
            <View style={styles.labelPill}>
              <Text variant="caption" color={m.deep} weight="bold">
                {m.label}
              </Text>
            </View>
            <Text variant="caption" color="rgba(255,255,255,0.85)" numeric>
              {ratingScore(rating)}
            </Text>
          </View>
        </View>
      </View>
      <Text variant="caption" color="rgba(255,255,255,0.78)" style={{ marginTop: 12, fontSize: 11, lineHeight: 15 }}>
        {houseViewDisclaimer(t)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: "row", alignItems: "center", gap: 8, paddingRight: 10, paddingLeft: 4, height: 30, borderWidth: StyleSheet.hairlineWidth },
  stripScore: { minWidth: 30, height: 22, borderRadius: 6, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 },
  box: { padding: 16, overflow: "hidden" },
  glow: { position: "absolute" },
  boxRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  badge: { width: 72, height: 72, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  labelPill: { backgroundColor: "#FFFFFF", borderRadius: 999, paddingHorizontal: 10, height: 22, alignItems: "center", justifyContent: "center" },
});
