// A crisp envelope for "Continue with email": a rounded letter with a folded flap, on a 24-unit grid.
import React from "react";
import Svg, { Path, Rect } from "react-native-svg";

export function MailIcon({ size = 20, color = "#FFFFFF" }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Rect x={3} y={5} width={18} height={14} rx={3} stroke={color} strokeWidth={2} />
      <Path d="M4 7.5L10.6 12.4C11.43 13.02 12.57 13.02 13.4 12.4L20 7.5" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
