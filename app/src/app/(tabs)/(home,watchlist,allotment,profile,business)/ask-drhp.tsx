// Ask AI about an IPO: a chat for one IPO. Factual questions (price, dates, subscription, registrar) are answered at
// once from the IPO data as a card (askInstant.ts). Everything else goes to the AI: with an uploaded DRHP / RHP the
// answer comes from it and names the pages (tapping a page opens the PDF there); otherwise from the IPO's own data.
// A clean white chat (light mode). Guided prompts for this stage of the issue, more by topic, and follow-up questions after each answer keep typing to a minimum.
// Open with /ask-drhp?slug=<ipo slug>, and &q=<question> to send one straight away.
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { Button, PressableScale, Screen, Text } from "@/components/ui";
import { AskError, askDrhp } from "@/features/ipos/api";
import { checkQuestion, failureText, MAX_QUESTION_CHARS, remainingLabel, type ChatMessage } from "@/features/ipos/ask";
import { cardQuestions, followUps, groupLabel, instantAnswer, instantKind, PROMPT_GROUPS, questionLabel } from "@/features/ipos/askInstant";
import type { Ipo } from "@/features/ipos/types";
import { CompanyLogo } from "@/features/ipos/components/IpoBits";
import { AiMark, Appear, InstantAnswerCard, RevealText, TypingDots } from "@/features/ipos/components/ask/AskParts";
import { useIpo } from "@/features/ipos/hooks";
import { documentUrl } from "@/features/ipos/summary";
import { openExternal, track } from "@/lib/analytics";
import { env } from "@/lib/env";
import { dateShort, todayIST } from "@/lib/format";
import { useT, type Translate } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";
import { useKeyboardOverlap } from "@/lib/useKeyboardOverlap";

let nextId = 0;
const newId = () => `m${++nextId}`;

export default function AskDrhpScreen() {
  const { colors, spacing, typography, mode } = useTheme();
  const t = useT();
  const { slug, q } = useLocalSearchParams<{ slug: string; q?: string }>();
  const ipo = useIpo(slug).data;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [blocked, setBlocked] = useState<string | null>(null); // limit reached / not switched on: stop asking AI
  const [group, setGroup] = useState(PROMPT_GROUPS[0].key);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null); // the answer being written in
  const [rated, setRated] = useState<Record<string, "up" | "down">>({});
  const [copied, setCopied] = useState<string | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { attach: keyboardRef, onLayout: measureForKeyboard, overlap: keyboardOverlap, open: keyboardOpen } = useKeyboardOverlap();
  const toEnd = (ms = 60) => setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), ms);

  const send = useCallback(
    async (raw: string) => {
      if (!ipo || sending) return;
      // A ready question arrives as its English text (its identity, used for instant answers and follow-ups) and is
      // shown, and sent to the AI, in the person's language. Typed text is used as typed.
      const question = raw.trim();
      if (checkQuestion(question)) return;
      const shown = questionLabel(question, t);
      void Haptics.selectionAsync().catch(() => undefined);
      setText("");
      setMessages((m) => [...m, { id: newId(), role: "user", text: shown, question }]);
      toEnd();

      // 1. A question about a figure: answered from the IPO data, at once.
      const card = instantAnswer(ipo, question, todayIST(), t);
      if (card) {
        track("ipo_ask_instant", { slug: ipo.slug, kind: card.kind });
        setSending(true);
        // A short pause reads as "looked it up" rather than a jump.
        setTimeout(() => {
          setMessages((m) => [...m, { id: newId(), role: "assistant", text: card.lead, question, instant: card }]);
          setSending(false);
          toEnd(120);
        }, 450);
        return;
      }
      if (blocked) {
        setMessages((m) => [...m, { id: newId(), role: "assistant", text: blocked, question, failure: "limit" }]);
        toEnd();
        return;
      }

      // 2. Anything else: the AI.
      setSending(true);
      try {
        const result = await askDrhp(ipo.id, shown);
        track("drhp_question", { slug: ipo.slug, outcome: result.outcome, pages: result.pages.length, actions: result.actions.length });
        const id = newId();
        setFresh(id);
        setMessages((m) => [...m, { id, role: "assistant", text: result.answer, question, result }]);
        if (result.remaining === 0) setBlocked(t("ipoDetail.chat.usedUp"));
      } catch (e) {
        const err = e instanceof AskError ? e : new AskError("busy", t("ipoDetail.chat.fail.busy"));
        const message = failureText(err.kind, err.message, t);
        track("drhp_question", { slug: ipo.slug, outcome: `failed:${err.kind}` });
        setMessages((m) => [...m, { id: newId(), role: "assistant", text: message, question, failure: err.kind }]);
        if (err.kind === "limit" || err.kind === "not_configured" || err.kind === "no_document" || err.kind === "not_available") setBlocked(message);
      } finally {
        setSending(false);
        toEnd(120);
      }
    },
    [ipo, sending, blocked, t],
  );

  // Keep the latest message in view when the keyboard opens.
  useEffect(() => {
    if (keyboardOpen) toEnd(80);
  }, [keyboardOpen, keyboardOverlap]);

  // A question tapped on the IPO page is sent as soon as the IPO has loaded, once.
  const asked = useRef(false);
  useEffect(() => {
    if (!ipo || !q || asked.current) return;
    asked.current = true;
    void send(q);
  }, [ipo, q, send]);

  const rate = (m: ChatMessage, value: "up" | "down") => {
    setRated((r) => ({ ...r, [m.id]: value }));
    track("ipo_ask_feedback", { slug: ipo?.slug ?? "", value, kind: m.instant ? `instant:${m.instant.kind}` : (m.result?.outcome ?? "unknown") });
  };
  const copy = async (m: ChatMessage) => {
    await Clipboard.setStringAsync(m.text).catch(() => undefined);
    setCopied(m.id);
    setTimeout(() => setCopied((c) => (c === m.id ? null : c)), 1500);
  };

  const name = ipo ? (ipo.display_name ?? ipo.name) : "";
  // The welcome line, split around the IPO name (drawn in the accent colour).
  const [welcomeBefore, welcomeAfter = ""] = t("ipoDetail.chat.welcome").split("{name}");
  const welcome = [welcomeBefore, welcomeAfter];
  const lastAnswer = [...messages].reverse().find((m) => m.role === "assistant");
  const askedSoFar = messages.filter((m) => m.role === "user").map((m) => m.question ?? m.text);
  const suggestions = lastAnswer?.question && !sending ? followUps(lastAnswer.question, askedSoFar) : [];
  const lastAi = [...messages].reverse().find((m) => m.result);
  const remaining = remainingLabel(lastAi?.result?.remaining ?? null, t);
  const disclaimer = lastAi?.result?.disclaimer ?? t("ipoDetail.chat.disclaimer");
  const prompts = PROMPT_GROUPS.find((g) => g.key === group) ?? PROMPT_GROUPS[0];
  const canSend = !sending && Boolean(ipo) && checkQuestion(text) === null;
  const starters = ipo ? cardQuestions(ipo.status).slice(0, 3) : [];
  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

  const ui = chatColors(mode === "dark", colors);
  const status = ipo ? statusLine(ipo, todayIST(), t) : null;
  const newChat = () => {
    setMessages([]);
    setMoreOpen(false);
    setFresh(null);
    track("ipo_ask_new_chat", { slug: ipo?.slug ?? "" });
  };

  return (
    <Screen style={{ backgroundColor: ui.bg }}>
      {/* Header: the IPO being asked about, with its live status; a fresh chat on the right */}
      <View style={[styles.header, { borderBottomColor: ui.line }]}>
        <PressableScale onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("ipoDetail.goBack")} style={styles.headerBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </PressableScale>
        <View style={styles.headerMid}>
          <View>
            {ipo ? <CompanyLogo uri={ipo.logo_url} name={name} size={34} /> : <AiMark size={34} />}
            <View style={[styles.headerSpark, { borderColor: ui.bg }]}>
              <AiMark size={16} />
            </View>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="title" numberOfLines={1}>
              {name || t("ipoDetail.chat.askAi")}
            </Text>
            <View style={styles.headerSub}>
              {status ? <View style={[styles.liveDot, { backgroundColor: status.dot }]} /> : null}
              <Text variant="caption" color="textMuted" numberOfLines={1} style={{ flexShrink: 1 }}>
                {status ? t("ipoDetail.chat.statusAssistant", { status: status.label }) : t("ipoDetail.chat.assistant")}
              </Text>
            </View>
          </View>
        </View>
        {messages.length ? (
          <PressableScale onPress={newChat} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("ipoDetail.chat.newChat")} style={[styles.newChat, { borderColor: ui.line }]}>
            <Ionicons name="create-outline" size={16} color={colors.text} />
            <Text variant="caption" weight="semibold">
              {t("ipoDetail.chat.new")}
            </Text>
          </PressableScale>
        ) : (
          <PressableScale onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("ipoDetail.chat.close")} style={styles.headerBtn}>
            <Ionicons name="close" size={22} color={colors.textMuted} />
          </PressableScale>
        )}
      </View>

      <View ref={keyboardRef} onLayout={measureForKeyboard} style={{ flex: 1, paddingBottom: keyboardOverlap }}>
        <ScrollView ref={scroll} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: 16 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {/* Welcome: about this IPO, left-aligned like a note */}
          {messages.length === 0 ? (
            <View style={[styles.welcome, { flex: 1 }]}>
              <AiMark size={44} />
              <Text variant="display" style={styles.hi}>
                {welcome[0]}
                <Text variant="display" style={[styles.hi, { color: ui.accent }]}>
                  {name || t("ipoDetail.chat.thisIpo")}
                </Text>
                {welcome[1]}
              </Text>
              {status ? (
                <View style={styles.facts}>
                  {status.chips.map((c) => (
                    <View key={c} style={[styles.fact, { backgroundColor: ui.soft }]}>
                      <Text variant="caption" weight="semibold" color="textMuted">
                        {c}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
              <Text variant="caption" color="textFaint" style={{ lineHeight: 18 }} onPress={() => setNoticeOpen((o) => !o)}>
                {noticeOpen ? t("ipoDetail.ask.notice") : `${t("ipoDetail.chat.infoOnly")} `}
                <Text variant="caption" color="text" weight="semibold">
                  {noticeOpen ? ` ${t("ipoDetail.showLess")}` : t("ipoDetail.readMore")}
                </Text>
              </Text>
            </View>
          ) : null}

          {/* Guided prompts */}
          {messages.length === 0 ? (
            <View style={{ gap: 10, marginTop: 4 }}>
              <Text variant="overline" color="textFaint">
                {moreOpen ? t("ipoDetail.chat.pickTopic") : t("ipoDetail.chat.tryAsking")}
              </Text>
              {(moreOpen ? prompts.questions : starters).map((question) => (
                <Appear key={`${moreOpen ? group : "start"}:${question}`}>
                  <Pill question={question} ui={ui} onPress={() => void send(question)} />
                </Appear>
              ))}
              {moreOpen ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 4 }} keyboardShouldPersistTaps="handled">
                  {PROMPT_GROUPS.map((g) => {
                    const on = g.key === group;
                    return (
                      <PressableScale key={g.key} onPress={() => setGroup(g.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.topic, { backgroundColor: on ? ui.accent : ui.soft }]}>
                        <Ionicons name={g.icon} size={13} color={on ? "#FFFFFF" : colors.textMuted} />
                        <Text variant="caption" weight="semibold" color={on ? "#FFFFFF" : "textMuted"}>
                          {groupLabel(g.key, t)}
                        </Text>
                      </PressableScale>
                    );
                  })}
                </ScrollView>
              ) : (
                <PressableScale onPress={() => setMoreOpen(true)} accessibilityRole="button" style={styles.moreLink}>
                  <Text variant="label" weight="semibold" color={ui.accent}>
                    {t("ipoDetail.chat.more")}
                  </Text>
                  <Ionicons name="chevron-down" size={14} color={ui.accent} />
                </PressableScale>
              )}
            </View>
          ) : null}

          {/* The conversation */}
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
                    ) : m.instant ? (
                      <InstantAnswerCard card={m.instant} />
                    ) : (
                      <RevealText text={m.text} animate={fresh === m.id} onDone={() => toEnd(40)} />
                    )}

                    {m.result?.pages.length && m.result.document ? (
                      <View style={{ gap: 6 }}>
                        <Text variant="caption" color="textFaint">
                          {t("ipoDetail.chat.source", { doc: t(`ipoDetail.docs.${m.result.document.docType}`) })}
                        </Text>
                        <View style={styles.wrap}>
                          {m.result.pages.map((p) => (
                            <PressableScale key={p} onPress={() => openExternal(documentUrl(env.supabaseUrl, { filePath: (m.result as NonNullable<ChatMessage["result"]>).document?.filePath ?? "" }, p), `Offer document page ${p}`)} accessibilityRole="link" accessibilityLabel={t("ipoDetail.openPage", { page: p })} style={[styles.page, { backgroundColor: ui.pill }]}>
                              <Ionicons name="document-text-outline" size={12} color={ui.pillText} />
                              <Text variant="caption" color={ui.pillText} numeric>
                                {t("ipoDetail.chat.page", { page: p })}
                              </Text>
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

                    {!m.failure && m.result?.outcome !== "refused" ? (
                      <View style={styles.tools}>
                        <Tool icon={rated[m.id] === "up" ? "thumbs-up" : "thumbs-up-outline"} label={t("ipoDetail.chat.helpful")} active={rated[m.id] === "up"} color={ui.accent} onPress={() => rate(m, "up")} />
                        <Tool icon={rated[m.id] === "down" ? "thumbs-down" : "thumbs-down-outline"} label={t("ipoDetail.chat.notHelpful")} active={rated[m.id] === "down"} color={ui.accent} onPress={() => rate(m, "down")} />
                        <Tool icon={copied === m.id ? "checkmark" : "copy-outline"} label={copied === m.id ? t("ipoDetail.chat.copied") : t("ipoDetail.chat.copy")} showLabel={copied === m.id} active={copied === m.id} color={ui.accent} onPress={() => void copy(m)} />
                      </View>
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

          {/* Follow-up questions */}
          {suggestions.length ? (
            <Appear delay={150}>
              <View style={{ gap: 10 }}>
                {suggestions.map((s) => (
                  <Pill key={s} question={s} ui={ui} onPress={() => void send(s)} />
                ))}
              </View>
            </Appear>
          ) : null}

          {messages.length > 0 ? (
            <Text variant="caption" color="textFaint" style={{ lineHeight: 17, marginTop: 4 }}>
              {disclaimer}
            </Text>
          ) : null}
        </ScrollView>

        {/* Composer: a white pill inside a soft tray */}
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
                placeholder={t("ipoDetail.chat.placeholder")}
                placeholderTextColor={colors.textFaint}
                maxLength={MAX_QUESTION_CHARS}
                multiline
                editable={Boolean(ipo)}
                onSubmitEditing={() => void send(text)}
                blurOnSubmit
                returnKeyType="send"
                style={[typography.body, styles.input, { color: colors.text }]}
                accessibilityLabel={t("ipoDetail.chat.input")}
              />
              <PressableScale onPress={() => void send(text)} disabled={!canSend} accessibilityRole="button" accessibilityLabel={t("ipoDetail.chat.send")} style={[styles.send, { backgroundColor: canSend ? ui.accent : ui.sendOff }]}>
                <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
              </PressableScale>
            </View>
          </View>
          <Text variant="caption" color="textFaint" align="center" style={{ marginTop: 6, fontSize: 11 }}>
            {t("ipoDetail.chat.mistakes")}
          </Text>
        </View>
      </View>
    </Screen>
  );
}

type ChatColors = ReturnType<typeof chatColors>;

/** A clean white chat in light mode (soft blue accents); the app's dark surfaces in dark mode. */
function chatColors(dark: boolean, colors: ReturnType<typeof useTheme>["colors"]) {
  return dark
    ? { bg: colors.background, soft: colors.surfaceAlt, line: colors.border, accent: "#818CF8", instant: "#FBBF24", instantSoft: "rgba(251,191,36,0.14)", pill: "rgba(129,140,248,0.14)", pillLine: "rgba(129,140,248,0.30)", pillText: "#C7D2FE", sendOff: colors.borderStrong }
    : { bg: "#FFFFFF", soft: "#F3F4F8", line: "#E6E8F0", accent: "#3B4FD8", instant: "#B45309", instantSoft: "#FEF3C7", pill: "#EEF1FD", pillLine: "#D8DEFA", pillText: "#2E3FC2", sendOff: "#B7BCC9" };
}

/** A suggested question (its English text) shown as a white card-pill in the person's language. The bolt marks a
 * question answered instantly from the IPO data. */
function Pill({ question, ui, onPress }: { question: string; ui: ChatColors; onPress: () => void }) {
  const t = useT();
  const instant = instantKind(question) !== null;
  const text = questionLabel(question, t);
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={t("ipoDetail.ask.chip", { q: text })} style={[styles.pill, { backgroundColor: ui.bg, borderColor: ui.line }]}>
      <View style={[styles.pillIcon, { backgroundColor: instant ? ui.instantSoft : ui.pill }]}>
        <Ionicons name={instant ? "flash" : "sparkles"} size={13} color={instant ? ui.instant : ui.accent} />
      </View>
      <Text variant="label" style={{ flex: 1, fontSize: 14.5, lineHeight: 20 }}>
        {text}
      </Text>
      <Ionicons name="arrow-forward" size={16} color={ui.accent} />
    </PressableScale>
  );
}

/** The IPO's live status for the header, and short facts for the welcome. */
function statusLine(ipo: Ipo, today: string, t: Translate): { label: string; dot: string; chips: string[] } {
  const board = t(ipo.board === "sme" ? "home.sme" : "home.mainboard");
  const chips = [board];
  if (ipo.price_band) chips.push(`₹${ipo.price_band}`);
  if (ipo.status === "open") {
    if (ipo.close_date) chips.push(ipo.close_date === today ? t("ipoDetail.st.closesToday") : t("ipoDetail.st.closes", { date: dateShort(ipo.close_date) }));
    return { label: t("ipoDetail.st.openNow"), dot: "#16A34A", chips };
  }
  if (ipo.status === "upcoming") {
    if (ipo.open_date) chips.push(t("ipoDetail.st.opens", { date: dateShort(ipo.open_date) }));
    return { label: t("status.upcoming"), dot: "#F59E0B", chips };
  }
  if (ipo.status === "closed") {
    if (ipo.listing_date) chips.push(t("ipoDetail.st.lists", { date: dateShort(ipo.listing_date) }));
    return { label: t("status.closed"), dot: "#9CA3AF", chips };
  }
  if (ipo.listing_date) chips.push(t("card.listedOn", { date: dateShort(ipo.listing_date) }));
  return { label: t("status.listed"), dot: "#3B82F6", chips };
}

function Tool({ icon, label, showLabel, active, color, onPress }: { icon: React.ComponentProps<typeof Ionicons>["name"]; label: string; showLabel?: boolean; active: boolean; color: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} style={styles.tool}>
      <Ionicons name={icon} size={15} color={active ? color : colors.textFaint} />
      {showLabel ? (
        <Text variant="caption" color={color}>
          {label}
        </Text>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 6, paddingRight: 12, height: 62, borderBottomWidth: StyleSheet.hairlineWidth },
  headerBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  headerSpark: { position: "absolute", right: -5, bottom: -5, borderWidth: 2, borderRadius: 10 },
  headerSub: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  newChat: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, height: 32 },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  fact: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  pillIcon: { width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  headerMid: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0 },
  welcome: { alignItems: "flex-start", justifyContent: "flex-end", gap: 14, paddingTop: 28 },
  hi: { fontSize: 26, lineHeight: 34, letterSpacing: -0.4 },
  pill: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 16, paddingLeft: 10, paddingRight: 14, paddingVertical: 11 },
  topic: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, paddingHorizontal: 12, height: 32 },
  moreLink: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", paddingVertical: 4, paddingHorizontal: 4 },
  mine: { alignSelf: "flex-end", maxWidth: "85%", paddingHorizontal: 16, paddingVertical: 11, borderRadius: 20, borderBottomRightRadius: 6, borderWidth: 1 },
  theirsRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingRight: 4 },
  typing: { paddingHorizontal: 14, paddingVertical: 10, alignSelf: "flex-start", borderRadius: 18 },
  failure: { flexDirection: "row", alignItems: "flex-start", gap: 8, padding: 12, borderRadius: 14 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  page: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, height: 28, borderRadius: 999 },
  tools: { flexDirection: "row", alignItems: "center", gap: 16, marginTop: -2 },
  tool: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 2 },
  tray: { borderRadius: 32, padding: 6 },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: 8, borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, paddingLeft: 18, paddingRight: 5, paddingVertical: 5 },
  // no focus box around the field on the web (the tray already shows where to type)
  input: { flex: 1, minHeight: 44, maxHeight: 120, paddingVertical: 11, fontSize: 16, ...(Platform.OS === "web" ? ({ outlineWidth: 0, outlineStyle: "none", boxShadow: "none" } as object) : {}) },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});
