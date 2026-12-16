// The industry story, full screen. Tap the right side for the next story and the left for the one before,
// hold to pause, swipe down to close. Each story has a box to message the team about it, and the last card
// is always "Ask us", where an owner sends any question to the Be IPO Ready team.
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, KeyboardAvoidingView, PanResponder, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type GestureResponderEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, Text } from "@/components/ui";
import { GradientFill } from "@/components/ui/GradientFill";
import { submitLead, useSavedContact, validateContact, type LeadContact } from "@/features/business/leads";
import { useSeen, useSeenStories, useStories } from "@/features/stories/api";
import { firstUnseen, groupTitle, ipoLine, playList, replyPayload, STORY_MS, type IpoStoryCard, type NewsStoryCard, type PlayItem, type StoryCard, type StoryGroup } from "@/features/stories/stories";
import { openExternal, track } from "@/lib/analytics";
import { dateShort, inrCompact, timeAgo } from "@/lib/format";
import { useT, type TranslationKey } from "@/lib/i18n";
import { palette } from "@/lib/theme/tokens";

const WHITE_70 = "rgba(255,255,255,0.72)";
const GLASS = "rgba(255,255,255,0.14)";

function close() {
  if (router.canGoBack()) router.back();
  else router.replace("/business");
}

/** The ready-made questions on the "Ask us" card (features/stories/stories.ts ASK_STARTERS, in the person's language). */
const STARTERS: TranslationKey[] = ["shell.story.starter1", "shell.story.starter2", "shell.story.starter3", "shell.story.starter4"];

export function StoryViewer() {
  const insets = useSafeAreaInsets();
  const t = useT();
  const { groups, loading, topic } = useStories();
  const seen = useSeen();
  const list = useMemo(() => playList(groups), [groups]);

  if (loading || !list.length) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 12 }]}>
        <StatusBar style="light" />
        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel={t("shell.common.close")} style={[styles.closeBtn, { alignSelf: "flex-end", marginRight: 12 }]}>
          <Ionicons name="close" size={26} color={palette.white} />
        </Pressable>
      </View>
    );
  }
  // Open at the first card not seen yet. Read once: the player keeps its own place after that.
  return <Player groups={groups} topic={topic} list={list} first={firstUnseen(list, seen)} />;
}

function Player({ groups, topic, list, first }: { groups: StoryGroup[]; topic: string | null; list: PlayItem[]; first: number }) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const mark = useSeenStories((s) => s.mark);

  const [pos, setPos] = useState(first);
  const [holding, setHolding] = useState(false);
  const [typing, setTyping] = useState(false);
  const [restart, setRestart] = useState(0);
  const [draft, setDraft] = useState<{ key: number; message: string; about: StoryCard | null }>({ key: 0, message: "", about: null });
  const [width, setWidth] = useState(1);
  // Pictures that failed to load: those stories fall back to the coloured design instead of a dark screen.
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => track("stories_open", { at: first }), [first]);

  const item = list[Math.min(pos, list.length - 1)];
  const group = groups[item.group];
  const timed = item.card.kind !== "ask";
  const paused = holding || typing;

  const next = useCallback(() => {
    if (pos < list.length - 1) setPos(pos + 1);
    else close();
  }, [pos, list.length]);
  const prev = useCallback(() => {
    setPos((p) => (p > 0 ? p - 1 : p));
    setRestart((r) => r + 1);
  }, []);

  useEffect(() => {
    mark(item.card.id);
  }, [item, mark]);

  // Load the next few pictures ahead, so moving on shows the photo at once.
  useEffect(() => {
    const ahead = list.slice(pos + 1, pos + 4).map((p) => (p.card.kind === "news" ? p.card.imageUrl : null)).filter((u): u is string => Boolean(u));
    if (ahead.length) void Image.prefetch(ahead, "memory-disk").catch(() => undefined);
  }, [list, pos]);

  // The bar for the story on screen fills over STORY_MS; holding or typing stops it where it is.
  const [progress] = useState(() => new Animated.Value(0));
  const value = useRef(0);
  useEffect(() => {
    const id = progress.addListener(({ value: v }) => (value.current = v));
    return () => progress.removeListener(id);
  }, [progress]);
  useEffect(() => {
    progress.setValue(0);
    value.current = 0;
  }, [pos, restart, progress]);
  useEffect(() => {
    if (!timed || paused) return;
    const anim = Animated.timing(progress, { toValue: 1, duration: STORY_MS * (1 - value.current), easing: Easing.linear, useNativeDriver: false });
    anim.start(({ finished }) => finished && next());
    return () => anim.stop();
  }, [timed, paused, pos, restart, progress, next]);

  // Swipe down to close.
  const [drag] = useState(() => new Animated.Value(0));
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => g.dy > 14 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
        onPanResponderGrant: () => setHolding(true),
        onPanResponderMove: (_e, g) => drag.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_e, g) => {
          setHolding(false);
          if (g.dy > 110) close();
          else Animated.spring(drag, { toValue: 0, useNativeDriver: false }).start();
        },
        onPanResponderTerminate: () => {
          setHolding(false);
          Animated.spring(drag, { toValue: 0, useNativeDriver: false }).start();
        },
      }),
    [drag],
  );

  const tap = (e: GestureResponderEvent) => (e.nativeEvent.locationX < width * 0.3 ? prev() : next());
  const askAt = list.findIndex((p) => p.card.kind === "ask");
  const goAsk = (message: string, about: StoryCard | null) => {
    setDraft((d) => ({ key: d.key + 1, message, about }));
    if (askAt >= 0) setPos(askAt);
  };

  const raw = item.card;
  const card: StoryCard = raw.kind === "news" && raw.imageUrl && broken.has(raw.imageUrl) ? { ...raw, imageUrl: null } : raw;
  const onImageError = (url: string) => setBroken((b) => new Set(b).add(url));
  return (
    <Animated.View style={[styles.root, { transform: [{ translateY: drag }], opacity: drag.interpolate({ inputRange: [0, 300], outputRange: [1, 0.4], extrapolate: "clamp" }) }]} {...pan.panHandlers}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {/* What the story shows, under everything else */}
        {card.kind === "news" ? <NewsBackdrop card={card} group={group} onError={onImageError} /> : <GradientFill from={group.from} to={group.to} />}

        {/* Bars and title */}
        <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 10, zIndex: 2 }}>
          <View style={styles.bars}>
            {Array.from({ length: item.count }, (_, i) => (
              <View key={i} style={styles.track}>
                {i < item.index || !timed ? (
                  <View style={[styles.fill, { width: i <= item.index ? "100%" : "0%" }]} />
                ) : i === item.index ? (
                  <Animated.View style={[styles.fill, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }]} />
                ) : null}
              </View>
            ))}
          </View>
          <View style={styles.header}>
            <View style={[styles.avatar, { overflow: "hidden" }]}>
              <GradientFill from={group.from} to={group.to} />
              <Ionicons name={group.icon} size={16} color={palette.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="label" weight="semibold" color={palette.white} numberOfLines={1}>
                {groupTitle(group, topic, t)}
              </Text>
              {card.kind === "news" ? (
                <Text variant="caption" color={WHITE_70} numberOfLines={1}>
                  {card.source} · {timeAgo(card.publishedAt)}
                </Text>
              ) : null}
            </View>
            {paused && timed ? <Ionicons name="pause" size={18} color={WHITE_70} /> : null}
            <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("shell.story.closeStories")} style={styles.closeBtn}>
              <Ionicons name="close" size={26} color={palette.white} />
            </Pressable>
          </View>
        </View>

        {card.kind === "ask" ? (
          <AskCard key={draft.key} draft={draft} bottom={insets.bottom} onTyping={setTyping} />
        ) : (
          <>
            {/* Tap left / right, hold to pause */}
            <Pressable
              style={{ flex: 1 }}
              onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
              onPress={tap}
              onLongPress={() => undefined}
              delayLongPress={250}
              onPressIn={() => setHolding(true)}
              onPressOut={() => setHolding(false)}
              accessibilityRole="button"
              accessibilityLabel={t("shell.story.next")}
              accessibilityHint={t("shell.story.nextHint")}
            >
              {card.kind === "news" ? <NewsBody card={card} title={groupTitle(group, topic, t)} /> : <IpoBody card={card} />}
            </Pressable>
            <ReplyBar card={card} bottom={insets.bottom} onTyping={setTyping} onNeedContact={goAsk} />
          </>
        )}
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

function NewsBackdrop({ card, group, onError }: { card: NewsStoryCard; group: StoryGroup; onError: (url: string) => void }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <GradientFill from={group.from} to={group.to} />
      {card.imageUrl ? (
        <Image source={{ uri: card.imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} cachePolicy="memory-disk" priority="high" onError={() => card.imageUrl && onError(card.imageUrl)} />
      ) : (
        <>
          <View style={[styles.blob, { top: -90, right: -110, width: 320, height: 320, borderRadius: 160 }]} />
          <View style={[styles.blob, { bottom: 120, left: -140, width: 280, height: 280, borderRadius: 140 }]} />
          <View style={{ position: "absolute", top: 120, right: 28 }}>
            <Ionicons name={group.icon} size={120} color="rgba(255,255,255,0.10)" />
          </View>
        </>
      )}
      {card.imageUrl ? <GradientFill from="rgba(0,0,0,0.30)" to="rgba(0,0,0,0.94)" /> : null}
    </View>
  );
}

function NewsBody({ card, title }: { card: NewsStoryCard; title: string }) {
  const t = useT();
  const plain = !card.imageUrl;
  const open = () => {
    track("stories_read", { video: card.video });
    if (card.video) openExternal(card.url, card.title);
    else router.push({ pathname: "/news-story", params: { id: card.newsId } });
  };
  return (
    <View style={[styles.body, plain && { justifyContent: "center" }]}>
      {plain ? (
        <Text variant="overline" color={palette.gold}>
          {title}
        </Text>
      ) : null}
      <View style={styles.pills}>
        <View style={styles.pill}>
          <Text variant="caption" weight="semibold" color={palette.white}>
            {card.source}
          </Text>
        </View>
        {card.video ? (
          <View style={[styles.pill, { backgroundColor: "rgba(220,38,38,0.85)" }]}>
            <Text variant="caption" weight="semibold" color={palette.white}>
              {`▶ ${t("shell.story.video")}`}
            </Text>
          </View>
        ) : null}
      </View>
      <Text variant="h1" color={palette.white} style={styles.shadow}>
        {card.title}
      </Text>
      {card.summary ? (
        <Text variant="body" color="rgba(255,255,255,0.86)" numberOfLines={7} style={styles.shadow}>
          {card.summary}
        </Text>
      ) : null}
      <Button title={card.video ? t("shell.story.watch") : t("shell.story.read")} icon={card.video ? "play" : "reader-outline"} variant="gold" textColor={palette.white} onPress={open} style={{ alignSelf: "flex-start", marginTop: 6 }} />
    </View>
  );
}

function IpoBody({ card }: { card: IpoStoryCard }) {
  const t = useT();
  const ipo = card.ipo;
  const name = ipo.display_name ?? ipo.name;
  const tba = t("shell.common.tba");
  const stats: [string, string][] = [
    [t("card.priceBand"), ipo.price_band ? `₹${ipo.price_band.replace(/^₹\s*/, "")}` : tba],
    [t("shell.notif.issueSize"), ipo.issue_size_cr ? `₹${ipo.issue_size_cr.toLocaleString("en-IN", { maximumFractionDigits: 1 })} Cr` : tba],
    [t("shell.story.minInvestment"), ipo.min_investment ? inrCompact(ipo.min_investment) : tba],
    [t("shell.notif.board"), ipo.board === "sme" ? t("home.sme") : t("shell.story.mainBoard")],
  ];
  return (
    <View style={[styles.body, { justifyContent: "center" }]}>
      <View style={styles.logo}>
        {ipo.logo_url ? <Image source={{ uri: ipo.logo_url }} style={{ width: 62, height: 62 }} contentFit="contain" /> : <Ionicons name="business" size={36} color={palette.navy900} />}
      </View>
      <Text variant="h1" color={palette.white} style={styles.shadow}>
        {name}
      </Text>
      <Text variant="body" color="rgba(255,255,255,0.88)">
        {ipoLine(ipo, dateShort, t)}
      </Text>
      <View style={styles.grid}>
        {stats.map(([k, v]) => (
          <View key={k} style={styles.tile}>
            <Text variant="caption" color={WHITE_70}>
              {k}
            </Text>
            <Text variant="title" weight="semibold" color={palette.white} numberOfLines={1}>
              {v}
            </Text>
          </View>
        ))}
      </View>
      <Text variant="bodySm" color="rgba(255,255,255,0.8)">
        {card.own ? t("shell.story.ownIpo") : t("shell.story.otherIpo")}
      </Text>
      <Button title={t("shell.story.seeIpo")} icon="open-outline" variant="gold" textColor={palette.white} onPress={() => router.push(`/ipo/${ipo.slug}`)} style={{ alignSelf: "flex-start" }} />
    </View>
  );
}

function ReplyBar({ card, bottom, onTyping, onNeedContact }: { card: StoryCard; bottom: number; onTyping: (v: boolean) => void; onNeedContact: (message: string, about: StoryCard) => void }) {
  const t = useT();
  const [contact] = useSavedContact();
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  const send = async () => {
    const message = text.trim();
    if (!message) return;
    if (validateContact(contact, t)) {
      onTyping(false);
      onNeedContact(message, card);
      return;
    }
    setState("sending");
    try {
      await submitLead({ ...contact, source: "business-hub", message, payload: replyPayload(card) });
      track("stories_message", { from: card.kind });
      setText("");
      setState("sent");
    } catch {
      setState("error");
    }
  };

  return (
    <View style={[styles.replyWrap, { paddingBottom: Math.max(bottom, 10) }]}>
      {state === "sent" || state === "error" ? (
        <Text variant="caption" color={state === "sent" ? "#86EFAC" : "#FCA5A5"} style={{ marginBottom: 6, marginLeft: 6 }}>
          {state === "sent" ? `✓ ${t("shell.story.sent")}` : t("shell.story.sendFailed")}
        </Text>
      ) : null}
      <View style={styles.reply}>
        <TextInput
          value={text}
          onChangeText={(v) => {
            setText(v);
            if (state !== "sending") setState("idle");
          }}
          onFocus={() => onTyping(true)}
          onBlur={() => onTyping(false)}
          placeholder={t("shell.story.askPh")}
          placeholderTextColor="rgba(255,255,255,0.6)"
          style={styles.replyInput}
          maxLength={500}
          returnKeyType="send"
          onSubmitEditing={send}
          accessibilityLabel={t("shell.story.messageA11y")}
        />
        <Pressable onPress={send} disabled={!text.trim() || state === "sending"} accessibilityRole="button" accessibilityLabel={t("shell.story.send")} hitSlop={8} style={[styles.sendBtn, { opacity: text.trim() ? 1 : 0.45 }]}>
          <Ionicons name={state === "sending" ? "ellipsis-horizontal" : "paper-plane"} size={18} color={palette.navy950} />
        </Pressable>
      </View>
    </View>
  );
}

interface AskProps {
  draft: { message: string; about: StoryCard | null };
  bottom: number;
  onTyping: (v: boolean) => void;
}

function AskCard(props: AskProps) {
  const [saved, save, loaded] = useSavedContact();
  // The form starts from the details saved on this phone, so it waits until they are read.
  return loaded ? <AskForm {...props} saved={saved} save={save} /> : null;
}

function AskForm({ draft, bottom, onTyping, saved, save }: AskProps & { saved: LeadContact; save: (c: LeadContact) => void }) {
  const t = useT();
  const [contact, setContact] = useState<LeadContact>(saved);
  const [message, setMessage] = useState(draft.message);
  const [editing, setEditing] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  const known = !validateContact(saved, t);
  const showFields = !known || editing;
  const about = draft.about && draft.about.kind !== "ask" ? (draft.about.kind === "news" ? draft.about.title : (draft.about.ipo.display_name ?? draft.about.ipo.name)) : null;

  const send = async () => {
    const text = message.trim();
    if (text.length < 3) return setError(t("shell.story.writeFirst"));
    const bad = validateContact(contact, t);
    if (bad) return setError(bad);
    setError(null);
    setState("sending");
    try {
      await submitLead({ ...contact, source: "business-hub", message: text, payload: draft.about ? replyPayload(draft.about) : { Tool: "Stories", Card: "Ask us" } });
      save(contact);
      track("stories_ask_sent", { about: Boolean(draft.about) });
      setState("sent");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("shell.story.sendNowFailed"));
      setState("idle");
    }
  };

  if (state === "sent") {
    return (
      <View style={[styles.body, { justifyContent: "center", alignItems: "center", paddingBottom: bottom + 40 }]}>
        <View style={[styles.logo, { backgroundColor: palette.gold }]}>
          <Ionicons name="checkmark" size={44} color={palette.white} />
        </View>
        <Text variant="h1" color={palette.white} align="center">
          {t("shell.story.thanks")}
        </Text>
        <Text variant="body" color={WHITE_70} align="center">
          {t("shell.story.withTeam")}
        </Text>
        <Button title={t("shell.common.done")} variant="gold" textColor={palette.white} onPress={close} style={{ marginTop: 8, minWidth: 160 }} />
      </View>
    );
  }

  const field = (key: keyof LeadContact, placeholder: string, extra: Partial<React.ComponentProps<typeof TextInput>> = {}) => (
    <TextInput
      value={contact[key]}
      onChangeText={(v) => setContact({ ...contact, [key]: v })}
      placeholder={placeholder}
      placeholderTextColor="rgba(255,255,255,0.5)"
      style={styles.field}
      onFocus={() => onTyping(true)}
      onBlur={() => onTyping(false)}
      {...extra}
    />
  );

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.askBody, { paddingBottom: bottom + 24 }]} keyboardShouldPersistTaps="handled">
      <View style={styles.askBadge}>
        <Image source={require("../../../assets/brand-icon-512.png")} style={{ width: 44, height: 44 }} contentFit="contain" />
      </View>
      <Text variant="display" color={palette.white}>
        {t("shell.story.anyQuestion")}
      </Text>
      <Text variant="body" color={WHITE_70}>
        {t("shell.story.askBody")}
      </Text>

      {about ? (
        <View style={styles.about}>
          <Ionicons name="return-down-forward" size={14} color={palette.gold} />
          <Text variant="caption" color={WHITE_70} numberOfLines={2} style={{ flex: 1 }}>
            {t("shell.story.about", { about })}
          </Text>
        </View>
      ) : null}

      <View style={styles.starters}>
        {STARTERS.map((k) => t(k)).map((s) => (
          <Pressable key={s} onPress={() => setMessage(s)} accessibilityRole="button" style={[styles.starter, message === s && { backgroundColor: palette.gold, borderColor: palette.gold }]}>
            <Text variant="caption" weight="medium" color={palette.white}>
              {s}
            </Text>
          </Pressable>
        ))}
      </View>

      <TextInput
        value={message}
        onChangeText={setMessage}
        placeholder={t("shell.story.typePh")}
        placeholderTextColor="rgba(255,255,255,0.5)"
        style={[styles.field, { minHeight: 96, textAlignVertical: "top", paddingTop: 12 }]}
        multiline
        maxLength={1000}
        onFocus={() => onTyping(true)}
        onBlur={() => onTyping(false)}
        accessibilityLabel={t("shell.story.yourQuestion")}
      />

      {showFields ? (
        <View style={{ gap: 10 }}>
          {field("name", t("shell.signIn.yourName"), { autoComplete: "name", textContentType: "name" })}
          {field("phone", t("shell.story.phone"), { keyboardType: "phone-pad", autoComplete: "tel", textContentType: "telephoneNumber" })}
          {field("company", t("shell.story.companyOptional"), { textContentType: "organizationName" })}
        </View>
      ) : (
        <Pressable onPress={() => setEditing(true)} accessibilityRole="button" style={styles.replyTo}>
          <Ionicons name="person-circle-outline" size={18} color={WHITE_70} />
          <Text variant="caption" color={WHITE_70} style={{ flex: 1 }} numberOfLines={1}>
            {t("shell.story.replyTo", { name: saved.name, contact: saved.phone || saved.email })}
          </Text>
          <Text variant="caption" weight="semibold" color={palette.gold}>
            {t("shell.profile.change")}
          </Text>
        </Pressable>
      )}

      {error ? (
        <Text variant="caption" color="#FCA5A5">
          {error}
        </Text>
      ) : null}
      <Button title={t("shell.story.sendTeam")} icon="paper-plane" variant="gold" textColor={palette.white} fullWidth loading={state === "sending"} onPress={send} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000" },
  bars: { flexDirection: "row", gap: 4 },
  track: { flex: 1, height: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.32)", overflow: "hidden" },
  fill: { height: 3, backgroundColor: palette.white },
  header: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10, paddingHorizontal: 4 },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "rgba(255,255,255,0.8)" },
  closeBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  bigIcon: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  blob: { position: "absolute", backgroundColor: "rgba(255,255,255,0.06)" },
  body: { flex: 1, justifyContent: "flex-end", paddingHorizontal: 20, paddingBottom: 18, gap: 12 },
  pills: { flexDirection: "row", gap: 8 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: GLASS },
  shadow: { textShadowColor: "rgba(0,0,0,0.45)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 },
  logo: { width: 84, height: 84, borderRadius: 22, backgroundColor: palette.white, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { width: "47%", flexGrow: 1, padding: 12, borderRadius: 14, backgroundColor: GLASS, gap: 2 },
  replyWrap: { paddingHorizontal: 12, paddingTop: 8 },
  reply: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 999, borderWidth: 1, borderColor: "rgba(255,255,255,0.55)", paddingLeft: 16, paddingRight: 5, minHeight: 48 },
  replyInput: { flex: 1, color: palette.white, fontSize: 15, paddingVertical: 10 },
  sendBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: palette.gold, alignItems: "center", justifyContent: "center" },
  askBody: { flexGrow: 1, justifyContent: "flex-end", paddingHorizontal: 20, paddingTop: 16, gap: 14 },
  askBadge: { width: 64, height: 64, borderRadius: 32, backgroundColor: palette.white, alignItems: "center", justifyContent: "center" },
  about: { flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 12, backgroundColor: GLASS },
  starters: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  starter: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: "rgba(255,255,255,0.4)" },
  field: { color: palette.white, fontSize: 15, borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,255,255,0.35)", backgroundColor: "rgba(255,255,255,0.08)", paddingHorizontal: 14, paddingVertical: 12 },
  replyTo: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 },
});
