// The company's logo, optional: choose, change or remove. Kept on this phone; used on the dashboard and the report.
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Image, StyleSheet, View } from "react-native";

import { PressableScale, Text } from "@/components/ui";
import { pickLogo } from "@/features/business/logo";
import { useLogo } from "@/features/business/useKpi";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function LogoPicker({ companyId }: { companyId: string }) {
  const { colors, radius } = useTheme();
  const { logo, save } = useLogo(companyId);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const choose = () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    void pickLogo()
      .then((picked) => (picked ? save(picked) : undefined))
      .catch((e: unknown) => setProblem(e instanceof Error ? e.message : "The logo could not be added."))
      .finally(() => setBusy(false));
  };

  return (
    <View style={{ gap: 6 }}>
      <View style={styles.row}>
        <PressableScale onPress={choose} accessibilityRole="button" accessibilityLabel={logo ? "Change company logo" : "Add company logo"} style={[styles.box, { borderColor: colors.borderStrong, borderRadius: radius.md }]}>
          {logo ? <Image source={{ uri: logo }} style={styles.image} resizeMode="contain" /> : <Ionicons name="image-outline" size={24} color={colors.textFaint} />}
        </PressableScale>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="title">Company logo</Text>
          <Text variant="caption" color="textMuted">
            Optional. Shown on your dashboard and PDF report.
          </Text>
          <View style={styles.row}>
            <PressableScale onPress={choose} accessibilityRole="button" hitSlop={8}>
              <Text variant="label" color="primary">
                {busy ? "Opening…" : logo ? "Change" : "Add logo"}
              </Text>
            </PressableScale>
            {logo ? (
              <PressableScale onPress={() => void save(null).catch(() => undefined)} accessibilityRole="button" hitSlop={8}>
                <Text variant="label" color="loss">
                  Remove
                </Text>
              </PressableScale>
            ) : null}
          </View>
        </View>
      </View>
      {problem ? (
        <Text variant="caption" color="loss">
          {problem}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  box: { width: 68, height: 68, borderWidth: 1, borderStyle: "dashed", alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: "#FFFFFF" },
  image: { width: 64, height: 64 },
});
