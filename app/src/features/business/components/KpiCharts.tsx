// Charts for the business dashboard, drawn with react-native-svg: a ring for a percentage, a sparkline on a tile,
// a six-month line for one KPI and paired bars for money in and out. One axis each; values are written, not guessed
// from colour.
import { area, curveMonotoneX, line } from "d3-shape";
import React, { useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";

import { PressableScale, Text } from "@/components/ui";
import { formatKpi, monthLabel, type Unit } from "@/features/business/kpi";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export interface Point {
  month: string;
  value: number | null;
}

/** Money in and money out: checked as a colour-blind safe pair on both surfaces. */
export function useMoneyColors() {
  const { mode } = useTheme();
  return { income: mode === "dark" ? "#3B82F6" : "#1D4ED8", cost: "#B8860B" };
}

export function Ring({ percent, size = 92, color, track, children }: { percent: number | null; size?: number; color: string; track: string; children?: React.ReactNode }) {
  const stroke = 9;
  const r = (size - stroke) / 2;
  const round = 2 * Math.PI * r;
  const share = Math.max(0, Math.min(100, percent ?? 0)) / 100;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        {share > 0 ? <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${round * share} ${round}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} /> : null}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.centre]}>{children}</View>
    </View>
  );
}

const scale = (values: number[], height: number, pad: number) => {
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max - min || 1;
  return (v: number) => pad + (1 - (v - min) / span) * (height - pad * 2);
};

export function Sparkline({ points, color, height = 30 }: { points: Point[]; color: string; height?: number }) {
  const [width, setWidth] = useState(0);
  const known = points.map((p, i) => ({ i, v: p.value })).filter((p): p is { i: number; v: number } => p.v !== null);
  const lo = Math.min(...known.map((p) => p.v));
  const hi = Math.max(...known.map((p) => p.v));
  const x = (i: number) => 3 + (i / Math.max(1, points.length - 1)) * (width - 6);
  const y = (v: number) => (hi === lo ? height / 2 : 3 + (1 - (v - lo) / (hi - lo)) * (height - 6));
  const last = known[known.length - 1];
  return (
    <View style={{ height }} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && known.length > 1 ? (
        <Svg width={width} height={height}>
          <Path d={line<{ i: number; v: number }>().x((p) => x(p.i)).y((p) => y(p.v)).curve(curveMonotoneX)(known) ?? ""} stroke={color} strokeWidth={2} fill="none" />
          <Circle cx={x(last.i)} cy={y(last.v)} r={3} fill={color} />
        </Svg>
      ) : null}
    </View>
  );
}

const CHART_HEIGHT = 150;

/** Six months of one KPI. Tap a month to read its value. */
export function TrendChart({ points, unit, selected, onSelect, color }: { points: Point[]; unit: Unit; selected: string; onSelect: (month: string) => void; color?: string }) {
  const { colors } = useTheme();
  const t = useT();
  const { income } = useMoneyColors();
  const ink = color ?? income;
  const [width, setWidth] = useState(0);
  const column = width / Math.max(1, points.length);
  const x = (i: number) => column * i + column / 2;
  const y = scale(points.map((p) => p.value ?? 0), CHART_HEIGHT, 14);
  type P = Point & { i: number };
  const all: P[] = points.map((p, i) => ({ ...p, i }));
  const path = line<P>().defined((p) => p.value !== null).x((p) => x(p.i)).y((p) => y(p.value as number)).curve(curveMonotoneX)(all) ?? "";
  const fill = area<P>().defined((p) => p.value !== null).x((p) => x(p.i)).y0(y(0)).y1((p) => y(p.value as number)).curve(curveMonotoneX)(all) ?? "";
  const chosen = points.find((p) => p.month === selected);
  return (
    <View style={{ gap: 6 }}>
      <Text variant="numMd" numeric>
        {formatKpi(chosen?.value ?? null, unit)}
        <Text variant="caption" color="textFaint">
          {"  "}
          {monthLabel(selected, false, t)}
        </Text>
      </Text>
      <View style={{ height: CHART_HEIGHT }} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 ? (
          <Svg width={width} height={CHART_HEIGHT}>
            <Line x1={0} x2={width} y1={y(0)} y2={y(0)} stroke={colors.chartGrid} strokeWidth={1} />
            <Path d={fill} fill={ink} fillOpacity={0.1} />
            <Path d={path} stroke={ink} strokeWidth={2} fill="none" />
            {all.map((p) => (p.value === null ? null : <Circle key={p.month} cx={x(p.i)} cy={y(p.value)} r={p.month === selected ? 6 : 4} fill={ink} stroke={colors.surface} strokeWidth={2} />))}
          </Svg>
        ) : null}
        <View style={[StyleSheet.absoluteFill, styles.row]}>
          {points.map((p) => (
            <PressableScale key={p.month} onPress={() => onSelect(p.month)} accessibilityRole="button" accessibilityLabel={`${monthLabel(p.month, false, t)}: ${formatKpi(p.value, unit)}`} style={{ flex: 1, height: CHART_HEIGHT }}>
              <View />
            </PressableScale>
          ))}
        </View>
      </View>
      <View style={styles.row}>
        {points.map((p) => (
          <Text key={p.month} variant="caption" color={p.month === selected ? "text" : "textFaint"} style={styles.axis}>
            {monthLabel(p.month, true, t)}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Money in against money out, month by month, with the chosen month written out. */
export function MoneyBars({ months, selected, onSelect, incomeLabel, costLabel }: { months: { month: string; income: number | null; cost: number | null }[]; selected: string; onSelect: (month: string) => void; incomeLabel: string; costLabel: string }) {
  const ink = useMoneyColors();
  const t = useT();
  const top = Math.max(1, ...months.flatMap((m) => [m.income ?? 0, m.cost ?? 0]));
  const chosen = months.find((m) => m.month === selected);
  const left = chosen && chosen.income !== null && chosen.cost !== null ? chosen.income - chosen.cost : null;
  const bar = (value: number | null, color: string) => <View style={{ width: 11, height: value === null ? 0 : Math.max(2, (value / top) * CHART_HEIGHT), backgroundColor: color, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />;
  return (
    <View style={{ gap: 10 }}>
      <View style={styles.legend}>
        {[
          { label: incomeLabel, value: chosen?.income ?? null, color: ink.income },
          { label: costLabel, value: chosen?.cost ?? null, color: ink.cost },
          { label: t("myBusiness.chart.leftOver"), value: left, color: null },
        ].map((s) => (
          <View key={s.label} style={{ flex: 1, gap: 2 }}>
            <View style={styles.key}>
              {s.color ? <Svg width={9} height={9}><Rect width={9} height={9} rx={2} fill={s.color} /></Svg> : null}
              <Text variant="caption" color="textMuted">
                {s.label}
              </Text>
            </View>
            <Text variant="numMd" numeric color={s.value !== null && s.value < 0 ? "loss" : "text"}>
              {formatKpi(s.value, "lakh")}
            </Text>
          </View>
        ))}
      </View>
      <View style={[styles.row, { alignItems: "flex-end" }]}>
        {months.map((m) => (
          <PressableScale key={m.month} onPress={() => onSelect(m.month)} accessibilityRole="button" accessibilityLabel={`${monthLabel(m.month, false, t)}: ${incomeLabel} ${formatKpi(m.income, "lakh")}, ${costLabel} ${formatKpi(m.cost, "lakh")}`} style={{ flex: 1, alignItems: "center", gap: 4 }}>
            <View style={[styles.pair, { height: CHART_HEIGHT, opacity: m.month === selected ? 1 : 0.55 }]}>
              {bar(m.income, ink.income)}
              {bar(m.cost, ink.cost)}
            </View>
            <Text variant="caption" color={m.month === selected ? "text" : "textFaint"}>
              {monthLabel(m.month, true, t)}
            </Text>
          </PressableScale>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row" },
  axis: { flex: 1, textAlign: "center" },
  legend: { flexDirection: "row", gap: 10 },
  key: { flexDirection: "row", alignItems: "center", gap: 5 },
  pair: { flexDirection: "row", alignItems: "flex-end", gap: 2 },
});
