// A top-to-bottom (or left-to-right) colour gradient that fills its parent. Put it first inside a view that has
// `overflow: "hidden"` when the parent has rounded corners. Drawn with react-native-svg (no extra native module).
import React, { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

export function GradientFill({ from, to, horizontal }: { from: string; to: string; horizontal?: boolean }) {
  const id = `g${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  // The wrapper fills the parent edge to edge. A percentage size on the drawing itself is measured without the
  // parent's padding, which left a strip uncovered, so the percentages are taken from this unpadded wrapper.
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2={horizontal ? "1" : "0"} y2={horizontal ? "0" : "1"}>
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
