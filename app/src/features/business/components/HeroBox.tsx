// The box at the top of the business dashboard: what was left over this month, large; the month switcher; margin as
// a ring; six months of profit; sales, expenses and margin; and a scoreboard. Always navy and gold, in both themes.
import { Ionicons } from "@expo/vector-icons";
import { area, curveMonotoneX, line } from "d3-shape";
import React, { useState } from "react";
import { Image, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from "react-native-svg";

import { GradientFill, PressableScale, Text } from "@/components/ui";
import { IndustryLogo } from "@/features/business/components/IndustryLogo";
import { Ring } from "@/features/business/components/KpiCharts";
import { themeOf } from "@/features/business/industryTheme";
import { monthLabel } from "@/features/business/kpi";
import { lakhText, type MoneySummary } from "@/features/business/owner";
import { useT } from "@/lib/i18n";
import { palette } from "@/lib/theme/tokens";

const SOFT = "rgba(255,255,255,0.66)";
const GLASS = "rgba(255,255,255,0.07)";
const WAVE = 64;

interface Props {
  industry: string;
  business: string;
  example: boolean;
  month: string;
  canGoNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onSelect: (month: string) => void;
  summary: MoneySummary;
  trend: { month: string; value: number | null }[];
  incomeLabel: string;
  costLabel: string;
  score: { icon: keyof typeof Ionicons.glyphMap; text: string; color: string }[];
  /** The company's own logo, shown instead of the industry mark. */
  logo?: string | null;
}

export function HeroBox({ industry, business, example, month, canGoNext, onPrevious, onNext, onSelect, summary, trend, incomeLabel, costLabel, score, logo }: Props) {
  const t = useT();
  const theme = themeOf(industry);
  const loss = summary.profit !== null && summary.profit < 0;
  const change = summary.profitChange;
  const changeColor = change !== null && change < 0 ? palette.lossBright : palette.gainBright;
  return (
    <View style={[styles.box, { borderColor: `${theme.glow}60`, shadowColor: theme.to }]}>
      <GradientFill from={theme.from} to={theme.to} />
      {/* soft gold rings in the corner */}
      <View style={styles.glow} pointerEvents="none">
        <Svg width={220} height={220}>
          <Circle cx={150} cy={50} r={110} fill={theme.glow} fillOpacity={0.07} />
          <Circle cx={160} cy={40} r={70} fill={theme.glow} fillOpacity={0.08} />
        </Svg>
      </View>

      <View style={styles.row}>
        {logo ? <Image source={{ uri: logo }} style={styles.logo} resizeMode="contain" accessibilityLabel={t("businessTools.hero.logo")} /> : <IndustryLogo industry={industry} size={40} />}
        <View style={{ flex: 1 }}>
          <Text variant="title" color={palette.white} numberOfLines={1}>
            {business}
          </Text>
          <Text variant="caption" color={theme.glow}>
            {example ? t("businessTools.hero.example") : t("businessTools.hero.owner")}
          </Text>
        </View>
        <View style={styles.switcher}>
          <PressableScale onPress={onPrevious} accessibilityRole="button" accessibilityLabel={t("businessTools.hero.previous")} hitSlop={10}>
            <Ionicons name="chevron-back" size={18} color={palette.white} />
          </PressableScale>
          <Text variant="label" color={palette.white}>
            {monthLabel(month, true, t)} {month.slice(2, 4)}
          </Text>
          <PressableScale onPress={() => canGoNext && onNext()} accessibilityRole="button" accessibilityLabel={t("businessTools.hero.next")} accessibilityState={{ disabled: !canGoNext }} hitSlop={10}>
            <Ionicons name="chevron-forward" size={18} color={canGoNext ? palette.white : "rgba(255,255,255,0.25)"} />
          </PressableScale>
        </View>
      </View>

      <View style={[styles.row, { alignItems: "flex-end" }]}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="overline" color={theme.glow}>
            {loss ? t("businessTools.hero.loss") : t("businessTools.hero.profit")}
          </Text>
          <Text variant="h1" numeric numberOfLines={1} adjustsFontSizeToFit color={loss ? palette.lossBright : palette.white} style={styles.big}>
            {lakhText(summary.profit)}
          </Text>
          {change !== null ? (
            <View style={[styles.chip, { backgroundColor: change < 0 ? "rgba(248,113,113,0.16)" : "rgba(74,222,128,0.16)" }]}>
              <Ionicons name={change < 0 ? "trending-down" : "trending-up"} size={14} color={changeColor} />
              <Text variant="caption" color={changeColor} weight="semibold">
                {t(change < 0 ? "businessTools.hero.less" : "businessTools.hero.more", { amount: lakhText(Math.abs(change)) })}
              </Text>
            </View>
          ) : (
            <Text variant="caption" color={SOFT}>
              {t("businessTools.hero.addBefore")}
            </Text>
          )}
        </View>
        <Ring percent={summary.margin} size={86} color={theme.glow} track="rgba(255,255,255,0.12)">
          <Text variant="title" numeric color={palette.white}>
            {summary.margin === null ? "—" : `${summary.margin.toFixed(0)}%`}
          </Text>
          <Text variant="caption" color={SOFT}>
            {t("businessTools.hero.margin")}
          </Text>
        </Ring>
      </View>

      <Wave points={trend} selected={month} onSelect={onSelect} glow={theme.glow} />

      <View style={styles.tiles}>
        {[
          { label: incomeLabel, value: lakhText(summary.income), note: summary.incomeChange === null ? "" : `${summary.incomeChange >= 0 ? "▲" : "▼"} ${Math.abs(summary.incomeChange).toFixed(1)}%`, icon: "arrow-down-circle" as const },
          { label: costLabel, value: lakhText(summary.cost), note: "", icon: "arrow-up-circle" as const },
          { label: t("businessTools.hero.kept"), value: summary.margin === null ? "—" : `₹${summary.margin.toFixed(1)}`, note: "", icon: "wallet" as const },
        ].map((t) => (
          <View key={t.label} style={styles.tile}>
            <Ionicons name={t.icon} size={16} color={theme.glow} />
            <Text variant="numMd" numeric numberOfLines={1} adjustsFontSizeToFit color={palette.white}>
              {t.value}
            </Text>
            <Text variant="caption" color={SOFT} numberOfLines={1}>
              {t.label}
            </Text>
            <Text variant="caption" color={SOFT}>
              {t.note || " "}
            </Text>
          </View>
        ))}
      </View>

      {score.length > 0 ? (
        <View style={[styles.score, { borderTopColor: `${theme.glow}60` }]}>
          {score.map((s) => (
            <View key={s.text} style={styles.scoreItem}>
              <Ionicons name={s.icon} size={15} color={s.color} />
              <Text variant="caption" color={palette.white} weight="semibold">
                {s.text}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Six months of profit as a gold wave; tap a month to move to it. */
function Wave({ points, selected, onSelect, glow }: { points: { month: string; value: number | null }[]; selected: string; onSelect: (month: string) => void; glow: string }) {
  const t = useT();
  const [width, setWidth] = useState(0);
  const known = points.map((p, i) => ({ ...p, i })).filter((p): p is { month: string; value: number; i: number } => p.value !== null);
  if (known.length < 2) return null;
  const lo = Math.min(...known.map((p) => p.value));
  const hi = Math.max(...known.map((p) => p.value));
  const x = (i: number) => (width / points.length) * (i + 0.5);
  const y = (v: number) => (hi === lo ? WAVE / 2 : 8 + (1 - (v - lo) / (hi - lo)) * (WAVE - 16));
  const path = line<(typeof known)[number]>().x((p) => x(p.i)).y((p) => y(p.value)).curve(curveMonotoneX)(known) ?? "";
  const fill = area<(typeof known)[number]>().x((p) => x(p.i)).y0(WAVE).y1((p) => y(p.value)).curve(curveMonotoneX)(known) ?? "";
  return (
    <View>
      <View style={{ height: WAVE }} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={WAVE}>
            <Defs>
              <LinearGradient id="profitWave" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={glow} stopOpacity={0.35} />
                <Stop offset="1" stopColor={glow} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={fill} fill="url(#profitWave)" />
            <Path d={path} stroke={glow} strokeWidth={2.5} fill="none" />
            {known.map((p) => (
              <Circle key={p.month} cx={x(p.i)} cy={y(p.value)} r={p.month === selected ? 5 : 2.5} fill={p.month === selected ? palette.white : glow} />
            ))}
          </Svg>
        ) : null}
      </View>
      <View style={{ flexDirection: "row" }}>
        {points.map((p) => (
          <PressableScale key={p.month} onPress={() => onSelect(p.month)} accessibilityRole="button" accessibilityLabel={t("businessTools.hero.monthProfit", { month: monthLabel(p.month, false, t), amount: lakhText(p.value) })} style={{ flex: 1, alignItems: "center", paddingVertical: 2 }}>
            <Text variant="caption" color={p.month === selected ? palette.white : SOFT} weight={p.month === selected ? "semibold" : "regular"}>
              {monthLabel(p.month, true, t)}
            </Text>
          </PressableScale>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 22, padding: 16, gap: 14, overflow: "hidden", borderWidth: 1, shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  logo: { width: 44, height: 44, borderRadius: 10, backgroundColor: "#FFFFFF" },
  glow: { position: "absolute", top: 0, right: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  switcher: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: GLASS, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  big: { fontSize: 38, lineHeight: 46 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  tiles: { flexDirection: "row", gap: 8 },
  tile: { flex: 1, backgroundColor: GLASS, borderRadius: 14, padding: 10, gap: 2 },
  score: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  scoreItem: { flexDirection: "row", alignItems: "center", gap: 5 },
});
