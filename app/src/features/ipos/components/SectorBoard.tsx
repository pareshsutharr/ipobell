// The sector board: every sector is a block you can tap. A bigger block has more IPOs; a deeper green block had a
// higher average listing-day gain. The figures are printed on each block, so colour is never the only signal.
import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { View } from "react-native";

import { PressableScale, Text } from "@/components/ui";
import { blockDetail, boardHeight, heatColor, heatLevel, sectorIcon, sectorShortName, treemap } from "@/features/ipos/sectorMap";
import type { SectorStat } from "@/features/ipos/sectors";
import { pct } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

interface Props {
  width: number;
  sectors: SectorStat[];
  onPress: (sector: string) => void;
}

const GAP = 3;

export function SectorBoard({ width, sectors, onPress }: Props) {
  const { mode } = useTheme();
  const t = useT();
  const dark = mode === "dark";
  const height = boardHeight(width);
  const blocks = useMemo(() => treemap(sectors.filter((s) => s.sector), (s) => s.total, width, height), [sectors, width, height]);

  return (
    <View style={{ width, height }} accessibilityLabel={t("ipoList.sectors.boardLabel")}>
      {blocks.map((b) => {
        const s = b.item;
        const name = s.sector as string;
        const color = heatColor(heatLevel(s.avgListingGain), dark);
        const w = b.w - GAP, h = b.h - GAP;
        const detail = blockDetail(w, h);
        const shortGain = pct(s.avgListingGain, { sign: true, decimals: 1 });
        const gain = s.avgListingGain === null ? t("ipoList.sectors.noListingYet") : t("ipoList.sectors.avgGainSpoken", { value: pct(s.avgListingGain, { sign: true, decimals: 1 }) });
        return (
          <PressableScale
            key={name}
            onPress={() => onPress(name)}
            accessibilityRole="button"
            accessibilityLabel={`${t(s.total === 1 ? "ipoList.map.stateOne" : "ipoList.map.stateMany", { name, n: s.total })}, ${gain}`}
            style={{ position: "absolute", left: b.x + GAP / 2, top: b.y + GAP / 2, width: w, height: h, borderRadius: 12, backgroundColor: color.fill, padding: detail === "full" ? 10 : 7, justifyContent: detail === "icon" ? "center" : "space-between", alignItems: detail === "icon" ? "center" : "flex-start", overflow: "hidden" }}
          >
            {detail === "none" ? null : <Ionicons name={sectorIcon(name) as keyof typeof Ionicons.glyphMap} size={detail === "full" ? 20 : 16} color={color.ink} />}
            {detail !== "icon" && detail !== "none" ? (
              <View style={{ alignSelf: "stretch" }}>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: color.ink, fontFamily: "Poppins_600SemiBold", fontSize: detail === "full" ? 13 : 11, lineHeight: detail === "full" ? 17 : 14 }}>
                  {sectorShortName(name)}
                </Text>
                {detail === "name" ? null : (
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ color: color.ink, opacity: 0.85, fontFamily: "Poppins_500Medium", fontSize: detail === "full" ? 11.5 : 10, lineHeight: detail === "full" ? 15 : 13 }}>
                    {t(s.total === 1 ? "ipoList.list.ipoOne" : "ipoList.list.ipoMany", { n: s.total })}
                    {detail === "stack" || detail === "mini" || s.avgListingGain === null ? "" : ` · ${shortGain}`}
                  </Text>
                )}
                {detail === "stack" && s.avgListingGain !== null ? (
                  <Text numberOfLines={1} style={{ color: color.ink, opacity: 0.85, fontFamily: "Poppins_500Medium", fontSize: 10, lineHeight: 13 }}>
                    {shortGain}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </PressableScale>
        );
      })}
    </View>
  );
}
