// Web app only: invites the person to put Be IPO Ready on their home screen. Android/desktop Chrome get a one-tap
// Install button (the browser's own prompt); iPhone Safari gets the two steps, since iOS has no install button.
// Hidden when already installed, on phones' own app builds, and for good once closed.
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { Image, Platform, StyleSheet, View } from "react-native";

import { Button, IconButton, Text } from "@/components/ui";
import { track } from "@/lib/analytics";
import { useTheme } from "@/lib/theme/ThemeProvider";
import { useSay } from "@/lib/wording";

const CLOSED_KEY = "bip.installCard.closed";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Mode = "hidden" | "prompt" | "ios";

function installed(): boolean {
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function isIosSafari(): boolean {
  const ua = navigator.userAgent;
  return /iphone|ipad|ipod/i.test(ua) && /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua);
}

/** Web, not installed yet, and not closed before. */
function offerable(): boolean {
  if (Platform.OS !== "web" || installed()) return false;
  try {
    return !localStorage.getItem(CLOSED_KEY);
  } catch {
    return true; // storage blocked: still offer it
  }
}

function startMode(): Mode {
  if (!offerable()) return "hidden";
  if ((window as Window & { __installPrompt?: InstallPromptEvent }).__installPrompt) return "prompt";
  return isIosSafari() ? "ios" : "hidden";
}

/** `flush`: the parent already has side padding. */
export function InstallAppCard({ flush }: { flush?: boolean } = {}) {
  const { colors, spacing, radius } = useTheme();
  const t = useSay();
  const [mode, setMode] = useState<Mode>(startMode);

  useEffect(() => {
    if (!offerable()) return;
    const w = window as Window & { __installPrompt?: InstallPromptEvent };
    const onPrompt = (e: Event) => {
      e.preventDefault();
      w.__installPrompt = e as InstallPromptEvent;
      setMode("prompt");
    };
    const onInstalled = () => setMode("hidden");
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (mode === "hidden") return null;

  const close = () => {
    setMode("hidden");
    try {
      localStorage.setItem(CLOSED_KEY, "1");
    } catch {
      // nothing to remember it in
    }
    track("install_card_close", { mode });
  };

  const install = async () => {
    const w = window as Window & { __installPrompt?: InstallPromptEvent };
    const ev = w.__installPrompt;
    if (!ev) return;
    track("install_card_tap", {});
    await ev.prompt();
    const { outcome } = await ev.userChoice;
    w.__installPrompt = undefined;
    track("install_card_result", { outcome });
    if (outcome === "accepted") setMode("hidden");
  };

  return (
    <View style={[styles.card, { marginHorizontal: flush ? 0 : spacing.lg, borderRadius: radius.lg, backgroundColor: colors.hero }]}>
      <View style={styles.row}>
        <Image source={{ uri: "/icons/icon-192.png" }} style={styles.icon} accessibilityIgnoresInvertColors />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="title" color="#FFFFFF">
            {t("shell.install.title")}
          </Text>
          <Text variant="caption" color="rgba(255,255,255,0.8)">
            {mode === "ios" ? t("shell.install.iosBody") : t("shell.install.body")}
          </Text>
        </View>
        <IconButton icon="close" accessibilityLabel={t("shell.common.close")} onPress={close} color="#FFFFFF" />
      </View>
      {mode === "prompt" ? (
        <Button title={t("shell.install.button")} icon="download-outline" variant="gold" onPress={() => void install()} />
      ) : (
        <View style={{ gap: 8 }}>
          <View style={styles.step}>
            <Text variant="caption" color="#FFFFFF" weight="semibold">
              1.
            </Text>
            <Text variant="caption" color="#FFFFFF" style={{ flex: 1 }}>
              {t("shell.install.step1Before")} <Ionicons name="share-outline" size={14} color="#FFFFFF" /> {t("shell.install.step1After")}
            </Text>
          </View>
          <View style={styles.step}>
            <Text variant="caption" color="#FFFFFF" weight="semibold">
              2.
            </Text>
            <Text variant="caption" color="#FFFFFF" style={{ flex: 1 }}>
              {t("shell.install.step2")}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: { width: 44, height: 44, borderRadius: 10, backgroundColor: "#FFFFFF" },
  step: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
});
