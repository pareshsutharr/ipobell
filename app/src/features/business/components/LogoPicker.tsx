// The company's logo, optional: choose, change or remove. Kept on this phone; used on the dashboard and the report.
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Image, StyleSheet, View } from "react-native";

import { PressableScale, Text } from "@/components/ui";
import { say } from "@/features/business/kpi";
import { pickLogo } from "@/features/business/logo";
import { useLogo } from "@/features/business/useKpi";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export function LogoPicker({ companyId }: { companyId: string }) {
  const { colors, radius } = useTheme();
  const t = useT();
  const { logo, save } = useLogo(companyId);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const choose = () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    void pickLogo()
      .then((picked) => (picked ? save(picked) : undefined))
      .catch((e: unknown) => setProblem(e instanceof Error ? say(t, e.message) : t("myBusiness.err.logoFailed")))
      .finally(() => setBusy(false));
  };

  return (
    <View style={{ gap: 6 }}>
      <View style={styles.row}>
        <PressableScale onPress={choose} accessibilityRole="button" accessibilityLabel={logo ? t("myBusiness.logo.change") : t("myBusiness.logo.add")} style={[styles.box, { borderColor: colors.borderStrong, borderRadius: radius.md }]}>
          {logo ? <Image source={{ uri: logo }} style={styles.image} resizeMode="contain" /> : <Ionicons name="image-outline" size={24} color={colors.textFaint} />}
        </PressableScale>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="title">{t("myBusiness.logo.company")}</Text>
          <Text variant="caption" color="textMuted">
            {t("myBusiness.logo.hint")}
          </Text>
          <View style={styles.row}>
            <PressableScale onPress={choose} accessibilityRole="button" hitSlop={8}>
              <Text variant="label" color="primary">
                {busy ? t("myBusiness.logo.opening") : logo ? t("myBusiness.logo.changeShort") : t("myBusiness.logo.addShort")}
              </Text>
            </PressableScale>
            {logo ? (
              <PressableScale onPress={() => void save(null).catch(() => undefined)} accessibilityRole="button" hitSlop={8}>
                <Text variant="label" color="loss">
                  {t("myBusiness.logo.remove")}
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
