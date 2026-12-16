// The map of India on the state-wise screen. Every state and union territory is a touch target; the name is
// printed where it fits, and states with more IPOs are drawn darker.
import React, { useMemo } from "react";
import { View } from "react-native";
import Svg, { Circle, G, Path, Text as SvgText } from "react-native-svg";

import { drawOrder, labelFor, MAP_HEIGHT, MAP_WIDTH, mapHeightFor, shadeLevel, touchRadius } from "@/features/ipos/indiaMap";
import type { MapState } from "@/features/ipos/indiaMapData";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

interface Props {
  width: number;
  /** IPOs per state name. */
  counts: Record<string, number>;
  onPress: (state: MapState) => void;
}

const FONT = 8.5;

export function IndiaMap({ width, counts, onPress }: Props) {
  const { colors, mode } = useTheme();
  const t = useT();
  const spoken = (name: string, n: number) => t(n === 1 ? "ipoList.map.stateOne" : "ipoList.map.stateMany", { name, n });
  const dark = mode === "dark";
  const states = useMemo(() => drawOrder(), []);
  const max = Math.max(0, ...Object.values(counts));
  // land without IPOs is pale; more IPOs, deeper gold
  const fills = dark ? ["#2A2F3A", "#5C4A1E", "#7D6424", "#A47F2A", "#D4A440"] : ["#EFEBE0", "#F0DFAE", "#E7C97A", "#D9B04E", "#B98A22"];
  const border = dark ? "#11151C" : "#FFFFFF";
  const ink = dark ? "#F3F0E8" : "#1F2937";
  const perPoint = MAP_WIDTH / width;

  return (
    <View style={{ width, height: mapHeightFor(width) }} accessibilityLabel={t("ipoList.map.label")}>
      <Svg width={width} height={mapHeightFor(width)} viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}>
        {states.map((s) => {
          const n = counts[s.name] ?? 0;
          return <Path key={s.name} d={s.d} fill={fills[shadeLevel(n, max)]} stroke={border} strokeWidth={1.1 * perPoint} strokeLinejoin="round" onPress={() => onPress(s)} accessibilityLabel={spoken(s.name, n)} />;
        })}
        {/* names, never in the way of a tap */}
        <G pointerEvents="none">
          {states.map((s) => {
            const label = labelFor(s, width, FONT);
            if (label.kind === "none") return null;
            const size = FONT * label.scale * perPoint;
            const lines = label.kind === "code" ? [label.text] : label.lines;
            const top = label.y - ((lines.length - 1) * size * 1.12) / 2 + size * 0.35;
            return lines.map((line, i) => (
              <SvgText key={`${s.name}-${i}`} x={label.x} y={top + i * size * 1.12} fontSize={size} fontWeight="600" fill={ink} textAnchor="middle">
                {line}
              </SvgText>
            ));
          })}
        </G>
        {/* small states and union territories: a round touch area, and a dot where there is no room for letters */}
        {states.map((s) => {
          const r = touchRadius(s, width);
          if (!r) return null;
          const n = counts[s.name] ?? 0;
          return (
            <G key={`${s.name}-touch`}>
              {/* a state that already carries its name or code needs no dot */}
              {labelFor(s, width, FONT).kind === "none" ? <Circle cx={s.x} cy={s.y} r={2.4 * perPoint} fill={n > 0 ? fills[4] : colors.textFaint} stroke={border} strokeWidth={0.8 * perPoint} pointerEvents="none" /> : null}
              <Circle cx={s.x} cy={s.y} r={r} fill="transparent" onPress={() => onPress(s)} accessibilityLabel={spoken(s.name, n)} />
            </G>
          );
        })}
      </Svg>
    </View>
  );
}
