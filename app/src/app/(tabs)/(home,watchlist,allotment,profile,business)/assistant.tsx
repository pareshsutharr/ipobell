// The AI assistant: a chat about IPOs across the whole app (open and upcoming issues, IPOs by date, sector, state
// or board, past listings, company details, news, IPO terms). Answers come from the `ask-assistant` Edge Function,
// which looks things up in the app's own data with Claude. IPOs named in an answer can be opened from it.
// Open with /assistant, and ?q=<question> to send one straight away (the home card's ready questions do this).
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { Button, PressableScale, Screen, Text } from "@/components/ui";
import { AiBrandMark } from "@/features/assistant/AiButton";
import { askAssistant } from "@/features/assistant/api";
import { ASSISTANT_MAX_QUESTION, checkAssistantQuestion, historyFor, STARTERS, type AssistantMessage } from "@/features/assistant/assistant";
import { AskError } from "@/features/ipos/api";
import { failureText, remainingLabel } from "@/features/ipos/ask";
import { AiMark, Appear, RevealText, TypingDots } from "@/features/ipos/components/ask/AskParts";
import { track } from "@/lib/analytics";
import { useLanguage, useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";
import { useKeyboardOverlap } from "@/lib/useKeyboardOverlap";

let nextId = 0;
const newId = () => `a${++nextId}`;

export default function AssistantScreen() {
  const { colors, spacing, typography, mode } = useTheme();
  const t = useT();
  const lang = useLanguage((s) => s.lang);
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { attach: keyboardRef, onLayout: measureForKeyboard, overlap: keyboardOverlap, open: keyboardOpen } = useKeyboardOverlap();
  const toEnd = (ms = 60) => setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), ms);

  const send = useCallback(
    async (raw: string) => {
      const question = raw.trim();
      if (sending || !checkAssistantQuestion(question)) return;
      void Haptics.selectionAsync().catch(() => undefined);
      setText("");
      const history = historyFor(messages);
      setMessages((m) => [...m, { id: newId(), role: "user", text: question }]);
      toEnd();
      if (blocked) {
        setMessages((m) => [...m, { id: newId(), role: "assistant", text: blocked, failure: "limit" }]);
        toEnd();
        return;
      }
      setSending(true);
      try {
        const result = await askAssistant(question, history, lang);
        track("assistant_question", { outcome: result.outcome, ipos: result.ipos.length, turn: history.length / 2 + 1 });
        const id = newId();
        setFresh(id);
        setMessages((m) => [...m, { id, role: "assistant", text: result.answer, result }]);
        if (result.remaining === 0) setBlocked(t("ipoDetail.chat.usedUp"));
      } catch (e) {
        const err = e instanceof AskError ? e : new AskError("busy", t("ipoDetail.chat.fail.busy"));
        const message = failureText(err.kind, err.message, t);
        track("assistant_question", { outcome: `failed:${err.kind}` });
        setMessages((m) => [...m, { id: newId(), role: "assistant", text: message, failure: err.kind }]);
        if (err.kind === "limit" || err.kind === "not_configured") setBlocked(message);
      } finally {
        setSending(false);
        toEnd(120);
      }
    },
    [messages, sending, blocked, lang, t],
  );

  useEffect(() => {
    if (keyboardOpen) toEnd(80);
  }, [keyboardOpen, keyboardOverlap]);

  // A ready question from the home card is sent once, as soon as the screen opens.
  const asked = useRef(false);
  useEffect(() => {
    if (!q || asked.current) return;
    asked.current = true;
    void send(q);
  }, [q, send]);

  const copy = async (m: AssistantMessage) => {
    await Clipboard.setStringAsync(m.text).catch(() => undefined);
    setCopied(m.id);
    setTimeout(() => setCopied((c) => (c === m.id ? null : c)), 1500);
  };
  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const newChat = () => {
    setMessages([]);
    setFresh(null);
    track("assistant_new_chat", {});
  };

  const ui = mode === "dark"
    ? { bg: colors.background, soft: colors.surfaceAlt, line: colors.border, accent: "#818CF8", pill: "rgba(129,140,248,0.14)", pillText: "#C7D2FE", sendOff: colors.borderStrong }
    : { bg: "#FFFFFF", soft: "#F3F4F8", line: "#E6E8F0", accent: "#3B4FD8", pill: "#EEF1FD", pillText: "#2E3FC2", sendOff: "#B7BCC9" };
  const lastAi = [...messages].reverse().find((m) => m.result);
  const remaining = remainingLabel(lastAi?.result?.remaining ?? null, t);
  const canSend = !sending && checkAssistantQuestion(text);

  return (
    <Screen style={{ backgroundColor: ui.bg }}>
      <View style={[styles.header, { borderBottomColor: ui.line }]}>
        <PressableScale onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("ipoDetail.goBack")} style={styles.headerBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </PressableScale>
        <View style={styles.headerMid}>
          <AiBrandMark size={36} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="title" numberOfLines={1}>
              {t("assistant.title")}
            </Text>
            <Text variant="caption" color="textMuted" numberOfLines={1}>
              {t("assistant.subtitle")}
            </Text>
          </View>
        </View>
        {messages.length ? (
          <PressableScale onPress={newChat} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("assistant.newChat")} style={[styles.newChat, { borderColor: ui.line }]}>
            <Ionicons name="create-outline" size={16} color={colors.text} />
            <Text variant="caption" weight="semibold">
              {t("assistant.home.new")}
            </Text>
          </PressableScale>
        ) : null}
      </View>

      <View ref={keyboardRef} onLayout={measureForKeyboard} style={{ flex: 1, paddingBottom: keyboardOverlap }}>
        <ScrollView ref={scroll} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: 16 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {messages.length === 0 ? (
            <View style={{ gap: 14, paddingTop: 24 }}>
              <AiBrandMark size={52} />
              <Text variant="display" style={styles.hi}>
                {t("assistant.welcome")}
              </Text>
              <Text variant="bodySm" color="textMuted" style={{ lineHeight: 20 }}>
                {t("assistant.welcomeBody")}
              </Text>
              <Text variant="caption" color="textFaint">
                {t("assistant.notice")}
              </Text>
              <Text variant="overline" color="textFaint" style={{ marginTop: 6 }}>
                {t("assistant.tryAsking")}
              </Text>
              {STARTERS.map((key) => (
                <Appear key={key}>
                  <PressableScale onPress={() => void send(t(key))} accessibilityRole="button" style={[styles.pill, { backgroundColor: ui.bg, borderColor: ui.line }]}>
                    <View style={[styles.pillIcon, { backgroundColor: ui.pill }]}>
                      <Ionicons name="sparkles" size={13} color={ui.accent} />
                    </View>
                    <Text variant="label" style={{ flex: 1, fontSize: 14.5, lineHeight: 20 }}>
                      {t(key)}
                    </Text>
                    <Ionicons name="arrow-forward" size={16} color={ui.accent} />
                  </PressableScale>
                </Appear>
              ))}
            </View>
          ) : null}

          {messages.map((m) =>
            m.role === "user" ? (
              <Appear key={m.id}>
                <View style={[styles.mine, { backgroundColor: ui.accent }]}>
                  <Text variant="body" color="#FFFFFF">
                    {m.text}
                  </Text>
                </View>
              </Appear>
            ) : (
              <Appear key={m.id}>
                <View style={styles.theirsRow}>
                  <AiMark size={26} />
                  <View style={{ flex: 1, gap: 10, paddingTop: 2 }}>
                    {m.failure ? (
                      <View style={[styles.failure, { backgroundColor: ui.soft }]}>
                        <Ionicons name="information-circle-outline" size={16} color={colors.textMuted} style={{ marginTop: 2 }} />
                        <Text variant="bodySm" color="textMuted" style={{ flex: 1 }}>
                          {m.text}
                        </Text>
                      </View>
                    ) : (
                      <RevealText text={m.text} animate={fresh === m.id} onDone={() => toEnd(40)} />
                    )}

                    {m.result?.ipos.length ? (
                      <View style={{ gap: 6 }}>
                        <Text variant="caption" color="textFaint">
                          {t("assistant.ipoLinks")}
                        </Text>
                        <View style={styles.wrap}>
                          {m.result.ipos.map((ipo) => (
                            <PressableScale key={ipo.slug} onPress={() => router.push({ pathname: "/ipo/[slug]", params: { slug: ipo.slug } })} accessibilityRole="link" accessibilityLabel={t("assistant.openIpo", { name: ipo.name })} style={[styles.ipo, { backgroundColor: ui.pill }]}>
                              <Text variant="caption" weight="semibold" color={ui.pillText} numberOfLines={1}>
                                {ipo.name}
                              </Text>
                              <Ionicons name="chevron-forward" size={12} color={ui.pillText} />
                            </PressableScale>
                          ))}
                        </View>
                      </View>
                    ) : null}

                    {m.result?.actions.length ? (
                      <View style={{ gap: 8 }}>
                        {m.result.actions.map((a, i) => (
                          <Button key={a.route} title={a.label} size="sm" variant={i === 0 ? "dark" : "secondary"} onPress={() => router.push(a.route as never)} />
                        ))}
                      </View>
                    ) : null}

                    {!m.failure ? (
                      <PressableScale onPress={() => void copy(m)} accessibilityRole="button" accessibilityLabel={t("ipoDetail.chat.copy")} hitSlop={8} style={styles.tool}>
                        <Ionicons name={copied === m.id ? "checkmark" : "copy-outline"} size={15} color={copied === m.id ? ui.accent : colors.textFaint} />
                        {copied === m.id ? (
                          <Text variant="caption" color={ui.accent}>
                            {t("ipoDetail.chat.copied")}
                          </Text>
                        ) : null}
                      </PressableScale>
                    ) : null}
                  </View>
                </View>
              </Appear>
            ),
          )}

          {sending ? (
            <View style={styles.theirsRow}>
              <AiMark size={26} />
              <View style={[styles.typing, { backgroundColor: ui.soft }]}>
                <TypingDots />
              </View>
            </View>
          ) : null}

          {messages.length > 0 ? (
            <Text variant="caption" color="textFaint" style={{ lineHeight: 17, marginTop: 4 }}>
              {t("assistant.disclaimer")}
            </Text>
          ) : null}
        </ScrollView>

        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: 8, backgroundColor: ui.bg }}>
          {blocked || remaining ? (
            <Text variant="caption" color="textFaint" align="center" style={{ paddingBottom: 6 }}>
              {blocked ?? remaining}
            </Text>
          ) : null}
          <View style={[styles.tray, { backgroundColor: ui.soft }]}>
            <View style={[styles.inputRow, { backgroundColor: ui.bg, borderColor: ui.line }]}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={t("assistant.placeholder")}
                placeholderTextColor={colors.textFaint}
                maxLength={ASSISTANT_MAX_QUESTION}
                multiline
                autoFocus={!q}
                onSubmitEditing={() => void send(text)}
                blurOnSubmit
                returnKeyType="send"
                style={[typography.body, styles.input, { color: colors.text }]}
                accessibilityLabel={t("assistant.input")}
              />
              <PressableScale onPress={() => void send(text)} disabled={!canSend} accessibilityRole="button" accessibilityLabel={t("assistant.send")} style={[styles.send, { backgroundColor: canSend ? ui.accent : ui.sendOff }]}>
                <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
              </PressableScale>
            </View>
          </View>
          <Text variant="caption" color="textFaint" align="center" style={{ marginTop: 6, fontSize: 11 }}>
            {t("assistant.mistakes")}
          </Text>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 6, paddingRight: 12, height: 62, borderBottomWidth: StyleSheet.hairlineWidth },
  headerBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  headerMid: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0 },
  newChat: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, height: 32 },
  hi: { fontSize: 26, lineHeight: 34, letterSpacing: -0.4 },
  pill: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 16, paddingLeft: 10, paddingRight: 14, paddingVertical: 11 },
  pillIcon: { width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  mine: { alignSelf: "flex-end", maxWidth: "85%", paddingHorizontal: 16, paddingVertical: 11, borderRadius: 20, borderBottomRightRadius: 6 },
  theirsRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingRight: 4 },
  typing: { paddingHorizontal: 14, paddingVertical: 10, alignSelf: "flex-start", borderRadius: 18 },
  failure: { flexDirection: "row", alignItems: "flex-start", gap: 8, padding: 12, borderRadius: 14 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  ipo: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, height: 30, borderRadius: 999, maxWidth: 260 },
  tool: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 2, alignSelf: "flex-start" },
  tray: { borderRadius: 32, padding: 6 },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: 8, borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, paddingLeft: 18, paddingRight: 5, paddingVertical: 5 },
  // no focus box around the field on the web (the tray already shows where to type)
  input: { flex: 1, minHeight: 44, maxHeight: 120, paddingVertical: 11, fontSize: 16, ...(Platform.OS === "web" ? ({ outlineWidth: 0, outlineStyle: "none", boxShadow: "none" } as object) : {}) },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});
