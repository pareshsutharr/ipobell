// A top-to-bottom (or left-to-right) colour gradient that fills its parent. Put it first inside a view that has
// `overflow: "hidden"` when the parent has rounded corners. Drawn with react-native-svg (no extra native module).
//
// See-through colours ("rgba(0,0,0,0.3)", "#00000080", "transparent") are split into a solid colour plus
// stopOpacity: native SVG ignores the alpha inside stopColor, which painted a photo's dark shade solid black on
// iPhone (the open story showed no picture).
import React, { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

export function splitAlpha(color: string): { color: string; opacity: number } {
  const c = color.trim();
  if (c === "transparent") return { color: "#000000", opacity: 0 };
  const rgba = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+%?)\s*)?\)$/i.exec(c);
  if (rgba) {
    const a = rgba[4] === undefined ? 1 : rgba[4].endsWith("%") ? parseFloat(rgba[4]) / 100 : parseFloat(rgba[4]);
    return { color: `rgb(${rgba[1]}, ${rgba[2]}, ${rgba[3]})`, opacity: Math.max(0, Math.min(1, a)) };
  }
  const hex8 = /^#([0-9a-f]{6})([0-9a-f]{2})$/i.exec(c);
  if (hex8) return { color: `#${hex8[1]}`, opacity: parseInt(hex8[2], 16) / 255 };
  const hex4 = /^#([0-9a-f]{3})([0-9a-f])$/i.exec(c);
  if (hex4) return { color: `#${hex4[1]}`, opacity: parseInt(hex4[2] + hex4[2], 16) / 255 };
  return { color: c, opacity: 1 };
}

export function GradientFill({ from, to, horizontal }: { from: string; to: string; horizontal?: boolean }) {
  const id = `g${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const a = splitAlpha(from);
  const b = splitAlpha(to);
  // The wrapper fills the parent edge to edge. A percentage size on the drawing itself is measured without the
  // parent's padding, which left a strip uncovered, so the percentages are taken from this unpadded wrapper.
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2={horizontal ? "1" : "0"} y2={horizontal ? "0" : "1"}>
            <Stop offset="0" stopColor={a.color} stopOpacity={a.opacity} />
            <Stop offset="1" stopColor={b.color} stopOpacity={b.opacity} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
