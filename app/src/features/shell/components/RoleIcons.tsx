// Be IPO Ready's own icons for the two sides of the app: "I invest in IPOs" and "I run a business".
// Solid shapes on a 24-unit grid with edges on whole units, so they read clearly at small sizes and carry the
// same weight as the extra-bold header logo at 28 to 32. They use the logo's navy and the brand gold, and sit
// in a soft tinted tile.
//   tone "light": pale tile on a white card (default)
//   tone "onNavy": solid gold tile on the navy business card, navy shapes, white door
//   active: a picked card; the tile turns solid navy with white shapes and the gold stays
import React from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";

import { useTheme } from "@/lib/theme/ThemeProvider";
import { palette } from "@/lib/theme/tokens";

export type RoleKind = "investor" | "business";
export type RoleTone = "light" | "onNavy";

/** Brand gold for fills, and a deeper shade of the same gold for the arrow line, so it shows on a pale tile. */
export const ROLE_GOLD = "#F5B731";
export const ROLE_GOLD_SOFT = "#ECB85B";
const ROLE_GOLD_LINE = "#D9981A";

interface Ink {
  tile: string;
  /** main shapes */
  ink: string;
  /** cut-outs (windows): the tile colour, so they read as holes */
  hole: string;
  gold: string;
  goldLine: string;
}

function inks(kind: RoleKind, dark: boolean, tone: RoleTone, active: boolean): Ink {
  if (active) return { tile: palette.navy900, ink: "#FFFFFF", hole: palette.navy900, gold: ROLE_GOLD, goldLine: ROLE_GOLD };
  if (tone === "onNavy") return { tile: ROLE_GOLD, ink: palette.navy950, hole: ROLE_GOLD, gold: "#FFFFFF", goldLine: palette.navy950 };
  if (dark) {
    const tile = kind === "investor" ? "#16243A" : "#2A2416";
    return { tile, ink: "#E8EDF5", hole: tile, gold: ROLE_GOLD, goldLine: ROLE_GOLD_SOFT };
  }
  const tile = kind === "investor" ? "#EDF2F9" : "#FDF4DF";
  return { tile, ink: palette.navy900, hole: tile, gold: ROLE_GOLD, goldLine: ROLE_GOLD_LINE };
}

/** Three rising bars (the newest in gold) under a trend line that ends in an arrow. */
function InvestorGlyph({ size, c }: { size: number; c: Ink }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={3} y={15} width={4} height={6} rx={1.25} fill={c.ink} opacity={0.4} />
      <Rect x={10} y={12} width={4} height={9} rx={1.25} fill={c.ink} opacity={0.7} />
      <Rect x={17} y={9} width={4} height={12} rx={1.25} fill={c.gold} />
      <Path d="M3.5 11L9 6.5L13 9L19.5 3.5" stroke={c.goldLine} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M16 3H20V7" stroke={c.goldLine} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** A company building with a side wing and a gold door, and a gold listing arrow rising off its shoulder. */
function BusinessGlyph({ size, c }: { size: number; c: Ink }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={13} y={12} width={6} height={9} rx={1.25} fill={c.ink} opacity={0.55} />
      <Rect x={3} y={6} width={11} height={15} rx={1.5} fill={c.ink} />
      <Rect x={5.5} y={8.5} width={2.5} height={2.5} rx={0.5} fill={c.hole} />
      <Rect x={9} y={8.5} width={2.5} height={2.5} rx={0.5} fill={c.hole} />
      <Rect x={5.5} y={12.5} width={2.5} height={2.5} rx={0.5} fill={c.hole} />
      <Rect x={9} y={12.5} width={2.5} height={2.5} rx={0.5} fill={c.hole} />
      <Rect x={7} y={16.5} width={3} height={4.5} rx={0.75} fill={c.gold} />
      <Path d="M16 9L21 4M17.5 3.5H21.5V7.5" stroke={c.goldLine} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** The role icon in its tinted tile. `tile` is the tile's side (default 40), `size` the drawing (default 24). */
export function RoleIcon({
  kind,
  tile = 40,
  size = 24,
  tone = "light",
  active = false,
  style,
}: {
  kind: RoleKind;
  tile?: number;
  size?: number;
  tone?: RoleTone;
  active?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { mode } = useTheme();
  const c = inks(kind, mode === "dark", tone, active);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width: tile, height: tile, borderRadius: Math.round(tile * 0.3), backgroundColor: c.tile, alignItems: "center", justifyContent: "center" }, style]}
    >
      {kind === "investor" ? <InvestorGlyph size={size} c={c} /> : <BusinessGlyph size={size} c={c} />}
    </View>
  );
}
