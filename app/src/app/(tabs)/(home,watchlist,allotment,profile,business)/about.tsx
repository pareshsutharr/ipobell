import * as Application from "expo-application";
import React from "react";
import { StyleSheet, View } from "react-native";

import { Text } from "@/components/ui";
import { TextPage } from "@/features/shell/components/TextPage";
import { env } from "@/lib/env";
import { useT } from "@/lib/i18n";
import { BrandMark } from "@/features/shell/components/Brand";

export default function AboutScreen() {
  const t = useT();
  return (
    <TextPage
      title={t("shell.about.title")}
      blocks={[
        {
          paragraphs: [t("shell.about.p1"), t("shell.about.p2")],
        },
        {
          heading: t("shell.about.dataHeading"),
          paragraphs: [t("shell.about.data")],
        },
        {
          heading: t("shell.about.premiumHeading"),
          paragraphs: [t("shell.about.premium")],
        },
        {
          heading: t("shell.about.importantHeading"),
          paragraphs: [t("shell.about.important")],
        },
      ]}
      links={[
        { label: t("shell.common.dataBy"), url: env.links.dataAttribution },
        { label: t("shell.about.website"), url: env.links.website },
        { label: t("shell.about.support"), url: env.links.support },
      ]}
    >
      <View style={styles.hero}>
        <BrandMark size={64} />
        <View>
          <Text variant="h2">Be IPO Ready</Text>
          <Text variant="bodySm" color="textMuted" numeric>
            {t("shell.common.version", { version: Application.nativeApplicationVersion ?? "1.0.0", build: Application.nativeBuildVersion ?? "dev" })}
          </Text>
        </View>
      </View>
    </TextPage>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 4 },
  logo: { width: 68, height: 68, borderRadius: 22, alignItems: "center", justifyContent: "center", borderWidth: 1 },
});
