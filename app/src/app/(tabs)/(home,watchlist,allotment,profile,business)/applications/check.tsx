// In-app registrar check: the registrar's own status page inside the app with IPO + PAN prefilled.
// Flow: page loads → we read the result if we can → user taps Done → popup Allotted / Partial / Not allotted → saved.
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, View } from "react-native";

import { Button, Screen, Text } from "@/components/ui";
import { fetchApplications, revealPan, type IpoApplication } from "@/features/applications/api";
import { type AssistedMessage, buildInjectedScript } from "@/features/applications/assistedCheck";
import { copyToClipboard } from "@/features/applications/clipboard";
import { useRecordManualResult } from "@/features/applications/hooks";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

type WebViewModule = typeof import("react-native-webview");

let WebViewMod: WebViewModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  WebViewMod = require("react-native-webview") as WebViewModule;
} catch {
  WebViewMod = null;
}

type Outcome = "allotted" | "partial" | "not_allotted";
type Detected = { status: Outcome | "not_found"; shares: number | null; applied: number | null };
/** What the page script managed to fill in, worded on screen in the reader's language. */
type Prefill = { ipo: string; panFilled: boolean; captcha: boolean; autoSubmitted: boolean };

class ApplicationNotFound extends Error {}
const NOT_FOUND = "application-not-found";

export default function AssistedCheckScreen() {
  const { application_id: applicationId } = useLocalSearchParams<{ application_id: string }>();
  const { colors } = useTheme();
  const t = useT();
  const record = useRecordManualResult();
  const [app, setApp] = useState<IpoApplication | null>(null);
  const [pan, setPan] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  const [oldHint, setOldHint] = useState<string | null>(null);
  const [detected, setDetected] = useState<Detected | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const webRef = useRef<InstanceType<WebViewModule["WebView"]> | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const apps = await fetchApplications();
        const found = apps.find((a) => a.id === applicationId) ?? null;
        if (!found) throw new ApplicationNotFound("Application not found");
        const p = await revealPan(found.pan_id);
        if (!alive) return;
        setApp(found);
        setPan(p);
      } catch (e) {
        if (alive) setError(e instanceof ApplicationNotFound ? NOT_FOUND : e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      alive = false;
    };
  }, [applicationId]);

  const url = app?.ipo?.registrar?.status_page || app?.ipo?.registrar?.website || null;
  const ipoName = app?.ipo?.display_name ?? app?.ipo?.name ?? "";
  const registrarName = app?.ipo?.registrar?.name ?? t("allotment.registrar");
  const injected = useMemo(() => (pan ? buildInjectedScript({ pan, ipoName }) : ""), [pan, ipoName]);

  const onMessage = useCallback((raw: string) => {
    let msg: AssistedMessage;
    try {
      msg = JSON.parse(raw) as AssistedMessage;
    } catch {
      return;
    }
    if (msg.kind === "prefilled") {
      if (typeof msg.panFilled === "boolean") setPrefill({ ipo: msg.ipo ?? "", panFilled: msg.panFilled, captcha: Boolean(msg.captcha), autoSubmitted: Boolean(msg.autoSubmitted) });
      else if (msg.note) setOldHint(msg.note);
    }
    if (msg.kind === "result" && msg.status) {
      const shares = msg.shares ?? null;
      const applied = msg.applied ?? null;
      const status: Detected["status"] =
        msg.status === "allotted" && shares !== null && applied !== null && shares > 0 && shares < applied ? "partial" : msg.status;
      setDetected({ status, shares, applied });
    }
  }, []);

  const save = useCallback(
    (status: Outcome) => {
      if (!app) return;
      const shares = status === "not_allotted" ? 0 : detected?.shares ?? null;
      record.mutate(
        { applicationId: app.id, status, shares, note: detected ? `page: ${detected.status} ${detected.shares ?? ""}/${detected.applied ?? ""}` : "user marked" },
        {
          onSuccess: () => router.back(),
          onError: (e) => Alert.alert(t("allotment.alert.couldNotSave"), e instanceof Error ? e.message : String(e)),
        },
      );
    },
    [app, detected, record, t],
  );

  const detectedText =
    detected?.status === "allotted"
      ? detected.shares
        ? t("allotment.check.allottedShares", { n: detected.shares })
        : t("allotment.status.allotted")
      : detected?.status === "partial"
        ? t("allotment.check.partialOf", { shares: String(detected.shares), applied: String(detected.applied) })
        : detected?.status === "not_allotted"
          ? t("allotment.status.notAllotted")
          : detected?.status === "not_found"
            ? t("allotment.check.noRecordYet")
            : null;

  const onDone = useCallback(() => {
    const suggestion =
      detected?.status === "not_found" ? t("allotment.check.pageShowsNoRecord") : detectedText ? t("allotment.check.pageShows", { result: detectedText }) : t("allotment.check.whatDidItShow");
    Alert.alert(t("allotment.check.markTitle"), suggestion, [
      { text: t("allotment.status.allotted"), onPress: () => save("allotted") },
      { text: t("allotment.check.partiallyAllotted"), onPress: () => save("partial") },
      { text: t("allotment.status.notAllotted"), style: "destructive", onPress: () => save("not_allotted") },
    ], { cancelable: true });
  }, [detected, detectedText, save, t]);

  const hint = prefill
    ? [
        prefill.ipo ? t("allotment.check.ipoPicked", { ipo: prefill.ipo }) : t("allotment.check.pickIpo"),
        prefill.panFilled ? t("allotment.check.panFilled") : t("allotment.check.typePan"),
        prefill.autoSubmitted ? t("allotment.checking") : prefill.captcha ? t("allotment.check.enterCaptcha") : t("allotment.check.tapSubmit"),
      ].join(" ")
    : (oldHint ?? t("allotment.check.loading"));
  const detectedColor = detected?.status === "allotted" ? colors.gain : detected?.status === "partial" ? colors.warning : detected?.status === "not_allotted" ? colors.loss : colors.text;

  return (
    <Screen>
      <PageHeader title={registrarName} subtitle={ipoName || t("allotment.check.subtitle")} />
      {error ? (
        <View style={styles.center}>
          <Text variant="title" align="center">
            {error === NOT_FOUND ? t("allotment.check.notFound") : error}
          </Text>
          <Button title={t("allotment.check.goBack")} variant="secondary" style={{ marginTop: 16 }} onPress={() => router.back()} />
        </View>
      ) : !app || !pan ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textMuted} />
        </View>
      ) : !url ? (
        <View style={styles.center}>
          <Text variant="title" align="center">
            {t("allotment.check.noStatusPage", { registrar: registrarName })}
          </Text>
        </View>
      ) : !WebViewMod ? (
        <View style={styles.center}>
          <Text variant="body" color="textMuted" align="center">
            {t("allotment.check.needsFullApp")}
          </Text>
        </View>
      ) : (
        <>
          <View style={[styles.banner, { backgroundColor: colors.surfaceAlt, borderBottomColor: colors.border }]}>
            <Text variant="label">
              PAN ••••{pan.slice(-4)} · {ipoName}
            </Text>
            {detectedText ? (
              <Text variant="label" color={detectedColor}>
                {t("allotment.check.tapDoneToSave", { result: detectedText })}
              </Text>
            ) : (
              <Text variant="caption" color="textMuted">
                {hint} {t("allotment.check.whenYouSee")}
              </Text>
            )}
          </View>
          <WebViewMod.WebView
            ref={webRef}
            source={{ uri: url }}
            style={{ flex: 1, backgroundColor: colors.background }}
            injectedJavaScript={injected}
            onMessage={(e) => onMessage(e.nativeEvent.data)}
            onNavigationStateChange={() => {
              webRef.current?.injectJavaScript(injected);
            }}
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            setSupportMultipleWindows={false}
            startInLoadingState
            renderLoading={() => (
              <View style={styles.center}>
                <ActivityIndicator color={colors.textMuted} />
              </View>
            )}
          />
          <View style={[styles.footer, { borderTopColor: colors.border, backgroundColor: colors.background }]}>
            <Button
              title={copied ? t("allotment.check.panCopied") : t("allotment.check.copyPan")}
              variant="secondary"
              size="sm"
              icon={copied ? "checkmark" : "copy-outline"}
              onPress={async () => {
                setCopied(await copyToClipboard(pan));
                setTimeout(() => setCopied(false), 2000);
              }}
            />
            <Button title={record.isPending ? t("allotment.saving") : t("allotment.done")} variant="dark" size="sm" style={{ flex: 1 }} loading={record.isPending} onPress={onDone} />
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  banner: { paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, gap: 4 },
  footer: { flexDirection: "row", gap: 8, alignItems: "center", paddingHorizontal: 16, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
});
