// Add figures from a file or a Google link: see the format for the industry, download the template, upload and
// check before saving, or connect a Google Sheet that is read again when the dashboard is opened.
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import React, { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { Button, Card, PressableScale, Screen, Text } from "@/components/ui";
import { TextField } from "@/features/business/components/Fields";
import { IndustryLogo } from "@/features/business/components/IndustryLogo";
import { columnsFor, FORMAT_RULES, type ImportResult } from "@/features/business/importData";
import { importFromFile, importFromLink, saveTemplate } from "@/features/business/importFiles";
import { industryOf } from "@/features/business/industries";
import { monthLabel, say } from "@/features/business/kpi";
import { mergeMonths, missingFor } from "@/features/business/missing";
import { removeLink, saveLink, saveMonths, useDriveLink, useKpiData } from "@/features/business/useKpi";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useAuth } from "@/lib/auth/store";
import { dateShort } from "@/lib/format";
import { useLanguage, useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

const STEPS = ["myBusiness.import.step1", "myBusiness.import.step2", "myBusiness.import.step3", "myBusiness.import.step4"] as const;

interface Preview extends ImportResult {
  from: string;
  /** Set when the figures came from a link, which is then kept. */
  link?: string;
}

export default function DashboardImportScreen() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  // Column names must stay in English for the file to be read, so other languages get a note saying so.
  const english = useLanguage((s) => s.lang) === "en";
  const userId = useAuth((s) => s.user?.id ?? null) ?? "none";
  const { ready, selection, company, months } = useKpiData();
  const { link: connected, reload } = useDriveLink(company.id, selection?.industry);
  const [showFormat, setShowFormat] = useState(false);
  const [url, setUrl] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const industry = industryOf(selection?.industry);

  /** One task at a time; its message on failure is shown on screen. */
  const run = (name: string, task: () => Promise<void>) => {
    if (busy) return;
    setBusy(name);
    setProblem(null);
    setDone(null);
    void task()
      .catch((e: unknown) => setProblem(e instanceof Error && e.message ? say(t, e.message) : t("myBusiness.err.generic")))
      .finally(() => setBusy(null));
  };

  const template = (type: "xlsx" | "csv") =>
    run(type, async () => {
      const said = await saveTemplate(industry!.value, industry!.label, type, t);
      if (said) setDone(said);
    });

  const upload = () =>
    run("file", async () => {
      setPreview(null);
      const result = await importFromFile(industry!.value, t);
      if (result) setPreview({ ...result, from: result.name });
    });

  const connect = () =>
    run("link", async () => {
      setPreview(null);
      const result = await importFromLink(industry!.value, url, t);
      setPreview({ ...result, from: t("myBusiness.import.googleLink"), link: url.trim() });
    });

  /** Ask for whatever the data did not answer; otherwise go to the dashboard. */
  const afterSaving = async (added: string[]) => {
    const after = mergeMonths(industry!.value, months, preview?.months ?? {});
    const gaps = added.filter((m) => missingFor(industry!.value, after[m]).needed.length);
    if (gaps.length) router.replace({ pathname: "/business-missing", params: { months: gaps.join(",") } });
    else router.dismissTo("/my-business");
  };

  const save = () =>
    run("save", async () => {
      if (!preview) return;
      await saveMonths(userId, company.id, industry!.value, preview.months);
      if (preview.link) {
        await saveLink(userId, company.id, industry!.value, { url: preview.link, syncedAt: Date.now() });
        await reload();
      }
      await afterSaving(Object.keys(preview.months));
    });

  const found = preview ? Object.keys(preview.months).sort() : [];
  const replaced = found.filter((m) => months[m]);

  return (
    <Screen>
      <PageHeader title={t("myBusiness.import.title")} subtitle={industry ? `${company.name} · ${say(t, industry.label)}` : undefined} />
      <ScrollView key={preview ? "check" : "choose"} contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 64, gap: spacing.lg }} keyboardShouldPersistTaps="handled">
        {!ready ? null : !industry ? (
          <>
            <Text variant="body">{t("myBusiness.import.chooseFirst")}</Text>
            <Button title={t("myBusiness.import.chooseIndustry")} iconRight="arrow-forward" onPress={() => router.replace("/business-setup")} />
          </>
        ) : (
          <>
            {!preview ? (
              <>
            {/* 1. The format */}
            <Card style={{ gap: 10 }}>
              <View style={styles.head}>
                <IndustryLogo industry={industry.value} size={40} />
                <View style={{ flex: 1 }}>
                  <Text variant="h3">{t("myBusiness.import.format")}</Text>
                  <Text variant="caption" color="textMuted">
                    {t("myBusiness.import.madeFor", { industry: say(t, industry.label) })}
                  </Text>
                </View>
              </View>
              <Button title={t("myBusiness.import.excel")} icon="download-outline" loading={busy === "xlsx"} onPress={() => template("xlsx")} />
              <Button title={t("myBusiness.import.csv")} icon="document-outline" variant="secondary" loading={busy === "csv"} onPress={() => template("csv")} />
              <Button title={showFormat ? t("myBusiness.import.hideFormat") : t("myBusiness.import.viewFormat")} icon={showFormat ? "eye-off-outline" : "eye-outline"} variant="secondary" onPress={() => setShowFormat(!showFormat)} />
              {showFormat ? (
                <View style={{ gap: 8 }}>
                  <Text variant="label">{t("myBusiness.import.columns")}</Text>
                  {!english ? (
                    <Text variant="caption" color="textMuted">
                      {t("myBusiness.import.columnsNote")}
                    </Text>
                  ) : null}
                  {[{ key: "month", header: "Month", question: "The month the figures are for, such as Nov 2026", optional: false }, ...columnsFor(industry.value)].map((c) => (
                    <View key={c.key} style={[styles.column, { borderColor: colors.border, borderRadius: radius.md }]}>
                      <Text variant="label">
                        {c.header}
                        {c.optional ? (
                          <Text variant="caption" color="textFaint">
                            {"  "}
                            {t("myBusiness.import.optional")}
                          </Text>
                        ) : null}
                      </Text>
                      <Text variant="caption" color="textMuted">
                        {say(t, c.question)}
                      </Text>
                    </View>
                  ))}
                  <Text variant="label">{t("myBusiness.import.rules")}</Text>
                  {FORMAT_RULES.map((r) => (
                    <Text key={r} variant="caption" color="textMuted">
                      • {say(t, r)}
                    </Text>
                  ))}
                </View>
              ) : null}
            </Card>

            {/* 2. Upload */}
            <Card style={{ gap: 10 }}>
              <Text variant="h3">{t("myBusiness.import.upload")}</Text>
              <Text variant="caption" color="textMuted">
                {t("myBusiness.import.uploadNote")}
              </Text>
              <Button title={t("myBusiness.import.choose")} icon="cloud-upload-outline" loading={busy === "file"} onPress={upload} />
            </Card>

            {/* 3. Google link */}
            <Card style={{ gap: 10 }}>
              <Text variant="h3">{t("myBusiness.import.drive")}</Text>
              {connected ? (
                <>
                  <Text variant="bodySm">
                    {t("myBusiness.import.connected", { date: dateShort(new Date(connected.syncedAt).toISOString()) })}
                  </Text>
                  <Text variant="caption" color="textFaint" numberOfLines={1}>
                    {connected.url}
                  </Text>
                  <Button title={t("myBusiness.import.updateNow")} icon="refresh" loading={busy === "update"} onPress={() => run("update", async () => {
                    const result = await importFromLink(industry.value, connected.url, t);
                    await saveMonths(userId, company.id, industry.value, result.months);
                    await saveLink(userId, company.id, industry.value, { url: connected.url, syncedAt: Date.now() });
                    await reload();
                    setDone(`${t("myBusiness.import.updated", { n: Object.keys(result.months).length })}${result.problems.length ? ` ${result.problems.join(" ")}` : ""}`);
                    const after = mergeMonths(industry.value, months, result.months);
                    const gaps = Object.keys(result.months).filter((m) => missingFor(industry.value, after[m]).needed.length);
                    if (gaps.length) router.push({ pathname: "/business-missing", params: { months: gaps.join(",") } });
                  })} />
                  <Button title={t("myBusiness.import.disconnect")} icon="unlink-outline" variant="secondary" onPress={() => run("off", async () => { await removeLink(userId, company.id, industry.value); await reload(); setDone(t("myBusiness.import.disconnected")); })} />
                </>
              ) : (
                <>
                  {STEPS.map((s, i) => (
                    <Text key={s} variant="caption" color="textMuted">
                      {i + 1}. {t(s)}
                    </Text>
                  ))}
                  <TextField value={url} onChangeText={setUrl} placeholder="https://docs.google.com/spreadsheets/…" autoCapitalize="none" keyboardType="url" />
                  <PressableScale onPress={() => void Clipboard.getStringAsync().then((text) => text && setUrl(text.trim())).catch(() => undefined)} accessibilityRole="button" style={styles.paste}>
                    <Ionicons name="clipboard-outline" size={16} color={colors.primary} />
                    <Text variant="label" color="primary">
                      {t("myBusiness.import.paste")}
                    </Text>
                  </PressableScale>
                  <View style={[styles.warning, { backgroundColor: colors.warningSoft, borderRadius: radius.md }]}>
                    <Ionicons name="lock-open-outline" size={18} color={colors.warning} />
                    <Text variant="caption" style={{ flex: 1 }}>
                      {t("myBusiness.import.warning")}
                    </Text>
                  </View>
                  <Button title={t("myBusiness.import.read")} icon="link-outline" loading={busy === "link"} disabled={!url.trim()} onPress={connect} />
                </>
              )}
            </Card>

              </>
            ) : null}

            {problem ? (
              <Text variant="bodySm" color="loss" accessibilityRole="alert">
                {problem}
              </Text>
            ) : null}
            {done ? (
              <Text variant="bodySm" color="gain">
                {done}
              </Text>
            ) : null}

            {/* Check before saving */}
            {preview ? (
              <Card style={{ gap: 10 }}>
                <Text variant="h3">{t("myBusiness.import.check")}</Text>
                <Text variant="caption" color="textMuted">
                  {t("myBusiness.import.from", { source: preview.from })}
                </Text>
                {found.length === 0 ? (
                  <Text variant="bodySm">{t("myBusiness.import.noMonth")}</Text>
                ) : (
                  found.map((m) => (
                    <View key={m} style={styles.found}>
                      <Ionicons name="checkmark-circle" size={18} color={colors.gain} />
                      <Text variant="bodySm" style={{ flex: 1 }}>
                        {monthLabel(m, false, t)}
                      </Text>
                      <Text variant="caption" color="textMuted">
                        {t("myBusiness.import.figures", { n: Object.keys(preview.months[m]).length })}
                        {months[m] ? t("myBusiness.import.updates") : ""}
                        {missingFor(industry.value, mergeMonths(industry.value, months, preview.months)[m]).needed.length ? t("myBusiness.import.missing", { n: missingFor(industry.value, mergeMonths(industry.value, months, preview.months)[m]).needed.length }) : ""}
                      </Text>
                    </View>
                  ))
                )}
                {preview.problems.map((p) => (
                  <Text key={p} variant="caption" color="loss">
                    {p}
                  </Text>
                ))}
                {preview.ignored.length ? (
                  <Text variant="caption" color="textFaint">
                    {t("myBusiness.import.notUsed", { columns: preview.ignored.join(", ") })}
                  </Text>
                ) : null}
                {replaced.length ? (
                  <Text variant="caption" color="textMuted">
                    {t("myBusiness.import.replaced", { n: replaced.length })}
                  </Text>
                ) : null}
                {found.length ? <Button title={t("myBusiness.import.save", { n: found.length })} icon="checkmark" loading={busy === "save"} onPress={save} /> : null}
                <Button title={t("myBusiness.cancel")} variant="secondary" onPress={() => setPreview(null)} />
              </Card>
            ) : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  column: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
  paste: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 4 },
  warning: { flexDirection: "row", gap: 10, padding: 10 },
  found: { flexDirection: "row", alignItems: "center", gap: 8 },
});
