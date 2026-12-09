// A logo for each industry: a white mark on the industry's own colour. One place, so it looks the same everywhere.
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";

import { GradientFill } from "@/components/ui";
import { themeOf } from "@/features/business/industryTheme";

const MARKS: Record<string, keyof typeof MaterialCommunityIcons.glyphMap> = {
  healthcare: "hospital-building",
  hotels: "bed-king",
  manufacturing: "factory",
  retail: "storefront",
  it: "laptop",
};

export function IndustryLogo({ industry, size = 44 }: { industry: string | null | undefined; size?: number }) {
  const mark = industry ? MARKS[industry] : undefined;
  const theme = themeOf(industry);
  const box = { width: size, height: size, borderRadius: size * 0.3 };
  return (
    <View style={[styles.box, box, !mark && { backgroundColor: "#4B5563" }]} accessibilityElementsHidden importantForAccessibility="no">
      {mark ? <GradientFill from={theme.accent} to={theme.from} /> : null}
      {mark ? <MaterialCommunityIcons name={mark} size={size * 0.58} color="#FFFFFF" /> : <Ionicons name="business" size={size * 0.55} color="#FFFFFF" />}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
});
