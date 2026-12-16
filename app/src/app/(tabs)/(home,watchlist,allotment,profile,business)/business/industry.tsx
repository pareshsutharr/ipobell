// My industry — Version 2, step 1: the owner chooses an industry and a business category. The KPI dashboard that
// follows uses this choice. Kept on this phone, per account.
import React, { useState } from "react";
import { ScrollView } from "react-native";
import { router } from "expo-router";

import { Button, Card, Screen, Text } from "@/components/ui";
import { say } from "@/features/business/kpi";
import { Field, OptionList } from "@/features/business/components/Fields";
import { industryOf, KPI_INDUSTRIES, parseSelection, suggestedIndustry } from "@/features/business/industries";
import { saveSelection, useKpiData } from "@/features/business/useKpi";
import { useOnboardingStatus } from "@/features/onboarding/useOnboarding";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useAuth } from "@/lib/auth/store";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function IndustryScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const userId = useAuth((s) => s.user?.id ?? null);
  const sector = useOnboardingStatus(userId, "business").saved?.answers.sector;
  const { selection: stored, company } = useKpiData();
  const [justSaved, setJustSaved] = useState<typeof stored>(null);
  const saved = justSaved ?? stored;
  // what the person has tapped on this visit; until then the saved choice, then the sign-up sector, is shown
  const [pickedIndustry, setPickedIndustry] = useState<string | null>(null);
  const [pickedCategory, setPickedCategory] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const industry = industryOf(pickedIndustry ?? saved?.industry ?? suggestedIndustry(sector));
  const category = pickedCategory ?? (saved && industry?.value === saved.industry ? saved.category : null);
  const isSaved = Boolean(saved && industry?.value === saved.industry && category === saved.category);

  const save = () => {
    const next = parseSelection({ industry: industry?.value, category });
    if (!next) return;
    setFailed(false);
    void saveSelection(userId ?? "none", company.id, next)
      .then(() => setJustSaved(next))
      .catch(() => setFailed(true));
  };

  return (
    <Screen>
      <PageHeader title={t("businessTools.ind.title")} subtitle={t("businessTools.ind.subtitle")} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.xl }}>
        <Field label={t("businessTools.ind.industry")} required>
          <OptionList
            options={KPI_INDUSTRIES.map((i) => ({ value: i.value, label: say(t, i.label) }))}
            value={industry?.value ?? null}
            onChange={(v) => {
              setPickedIndustry(v);
              setPickedCategory(null);
            }}
            compact
          />
        </Field>

        {industry ? (
          <>
            <Field label={t("businessTools.ind.category")} required>
              <OptionList options={industry.categories.map((c) => ({ value: c, label: say(t, c) }))} value={category} onChange={setPickedCategory} compact />
            </Field>
            <Card variant="alt" style={{ gap: 8 }}>
              <Text variant="title">{t("businessTools.ind.uses")}</Text>
              <Text variant="bodySm" color="textMuted">
                {t("businessTools.ind.enter", { list: say(t, industry.inputs) })}
              </Text>
              <Text variant="bodySm" color="textMuted">
                {t("businessTools.ind.see", { list: say(t, industry.kpis) })}
              </Text>
            </Card>
            {isSaved ? (
              <Button title={t("businessTools.ind.open")} iconRight="arrow-forward" onPress={() => router.navigate("/my-business")} />
            ) : (
              <Button title={t("businessTools.ind.save")} disabled={!category} onPress={save} />
            )}
            {failed ? (
              <Text variant="caption" color="loss">
                {t("businessTools.ind.failed")}
              </Text>
            ) : null}
          </>
        ) : null}

        <Text variant="caption" color="textFaint">
          {t("businessTools.ind.savedNote")}
        </Text>
      </ScrollView>
    </Screen>
  );
}
