// Pieces of the IPO chat: the assistant's mark, the typing dots, an answer that writes itself in, and the
// instant data card (price, dates, subscription, registrar) drawn from the IPO data.
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";

import { Text } from "@/components/ui";
import { GradientFill } from "@/components/ui/GradientFill";
import type { InstantCard } from "@/features/ipos/askInstant";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

export const AI_FROM = "#4F46E5";
export const AI_TO = "#DB2777";

/** The round sparkle mark shown next to every answer. */
export function AiMark({ size = 28 }: { size?: number }) {
  return (
    <View style={[styles.mark, { width: size, height: size, borderRadius: size / 2 }]}>
      <GradientFill from={AI_FROM} to={AI_TO} />
      <Ionicons name="sparkles" size={size * 0.5} color="#FFFFFF" />
    </View>
  );
}

/** Three dots that rise in turn while the answer is on its way. */
export function TypingDots() {
  const { colors } = useTheme();
  const t = useT();
  const dots = useState(() => [0, 1, 2].map(() => new Animated.Value(0)))[0];
  useEffect(() => {
    const loops = dots.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 140),
          Animated.timing(v, { toValue: 1, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration: 300, easing: Easing.in(Easing.quad), useNativeDriver: true }),
          Animated.delay((2 - i) * 140 + 200),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [dots]);
  return (
    <View style={styles.dots} accessibilityLabel={t("ipoDetail.chat.writing")}>
      {dots.map((v, i) => (
        <Animated.View key={i} style={[styles.dot, { backgroundColor: colors.textMuted, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }] }]} />
      ))}
    </View>
  );
}

/** Fades and slides a new message in. */
export function Appear({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const v = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 260, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v, delay]);
  return <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>{children}</Animated.View>;
}

/** Writes a fresh answer in word by word (quickly: the whole answer within about a second). Old answers show at once. */
export function RevealText({ text, animate, onDone }: { text: string; animate: boolean; onDone?: () => void }) {
  const words = text.split(/(\s+)/);
  const [shown, setShown] = useState(animate ? 0 : words.length);
  useEffect(() => {
    if (!animate) return;
    const step = Math.max(1, Math.ceil(words.length / 40));
    const timer = setInterval(() => {
      setShown((n) => {
        const next = Math.min(words.length, n + step);
        if (next >= words.length) {
          clearInterval(timer);
          onDone?.();
        }
        return next;
      });
    }, 24);
    return () => clearInterval(timer);
    // The text of a message never changes; run once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Text variant="body" style={{ lineHeight: 22 }}>
      {words.slice(0, shown).join("")}
    </Text>
  );
}

const STEP_COLOR = { done: "#16A34A", now: AI_TO, next: AI_FROM, later: "#9CA3AF" } as const;

/** A factual answer as a card: a plain sentence, then the exact figures (or a timeline for dates). */
export function InstantAnswerCard({ card }: { card: InstantCard }) {
  const { colors, radius } = useTheme();
  const t = useT();
  return (
    <View style={{ gap: 10 }}>
      <Text variant="body" style={{ lineHeight: 22 }}>
        {card.lead}
      </Text>
      <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.md }]}>
        <View style={styles.cardHead}>
          <Text variant="overline" color="textFaint">
            {card.title}
          </Text>
          <View style={[styles.badge, { backgroundColor: colors.surfaceAlt }]}>
            <Ionicons name="flash" size={10} color={colors.textMuted} />
            <Text variant="caption" color="textMuted" style={{ fontSize: 10, lineHeight: 13 }}>
              {t("ipoDetail.chat.liveData")}
            </Text>
          </View>
        </View>

        {card.timeline ? (
          <View style={{ marginTop: 4 }}>
            {card.timeline.map((s, i) => (
              <View key={s.label} style={styles.step}>
                <View style={styles.rail}>
                  <View style={[styles.stepDot, { backgroundColor: STEP_COLOR[s.state], transform: [{ scale: s.state === "now" || s.state === "next" ? 1.25 : 1 }] }]} />
                  {i < (card.timeline?.length ?? 0) - 1 ? <View style={[styles.line, { backgroundColor: s.state === "done" ? STEP_COLOR.done : colors.border }]} /> : null}
                </View>
                <View style={styles.stepBody}>
                  <Text variant="label" color={s.state === "later" || s.state === "done" ? "textMuted" : "text"} weight={s.state === "now" || s.state === "next" ? "semibold" : undefined}>
                    {s.label}
                  </Text>
                  <Text variant="label" numeric color={s.state === "later" || s.state === "done" ? "textMuted" : "text"} weight={s.state === "now" || s.state === "next" ? "semibold" : undefined}>
                    {s.state === "now" ? t("ipoDetail.day.today") : s.date}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {card.rows.map((r, i) => (
          <View key={`${r.label}${i}`} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
            <Text variant="bodySm" color="textMuted" style={{ flexShrink: 0 }}>
              {r.label}
            </Text>
            <Text variant={r.strong ? "title" : "bodySm"} numeric style={styles.value}>
              {r.value}
            </Text>
          </View>
        ))}
      </View>
      {card.note ? (
        <Text variant="caption" color="textFaint">
          {card.note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { overflow: "hidden", alignItems: "center", justifyContent: "center" },
  dots: { flexDirection: "row", gap: 5, paddingVertical: 6, paddingHorizontal: 2 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  card: { borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 10 },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  badge: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingVertical: 9 },
  value: { flex: 1, textAlign: "right" },
  step: { flexDirection: "row", gap: 12, minHeight: 34 },
  rail: { width: 12, alignItems: "center", paddingTop: 5 },
  stepDot: { width: 10, height: 10, borderRadius: 5 },
  line: { width: 2, flex: 1, marginTop: 2, borderRadius: 1 },
  stepBody: { flex: 1, flexDirection: "row", justifyContent: "space-between", paddingBottom: 12 },
});
