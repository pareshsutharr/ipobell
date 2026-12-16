// A banner box whose slides come in from the right, one after another, by themselves and without end. Each slide is
// a picture (light background, the subject on the right) with the words and one button written over its empty left
// half, and opens one thing the app does. While a finger is on it the box waits; it starts moving again when the
// finger lifts. Used at the top of the IPO list: one set of slides for investors, one for business owners.
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, type Href } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";

import { GradientFill, PressableScale, Text } from "@/components/ui";
import { track } from "@/lib/analytics";
import { useTheme } from "@/lib/theme/ThemeProvider";
import { useSay } from "@/lib/wording";

export interface BannerSlide {
  key: string;
  /** The slide's picture: 2.9 wide to 1 high, its left half plain so the words can sit on it. */
  image?: number;
  /** Shown on a soft colour wash while a slide has no picture. */
  icon?: keyof typeof Ionicons.glyphMap;
  /** The colour of the button and the dot, matched to the picture; and the colour of the words on the button. */
  accent: string;
  accentText?: string;
  title: string;
  body: string;
  button: string;
  /** Where the slide goes. Tabs are switched to (navigate); a page is pushed on top. */
  href: Href;
  tab: boolean;
}

/** The pictures are light in both light and dark mode, so the words on them are always dark. */
const INK = "#0E1B33";
const INK_MUTED = "#4D5A73";
/** Shape of the pictures (width / height); the box takes its height from its width so nothing is cut. */
const RATIO = 2.9;

/** Seconds a slide stays before the next one comes in from the right. */
const AUTO_SECONDS = 4;
/** How long the slide-in takes, so the jump back to the start happens after it. */
const SLIDE_MS = 450;

function wash(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

export function BannerCarousel({ slides, name }: { slides: BannerSlide[]; name: string }) {
  const { colors, spacing } = useTheme();
  const t = useSay();
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const at = useRef(0); // position in the loop
  const COUNT = slides.length;
  // The first slide is repeated at the end, so the move from the last slide to the first also comes from the right.
  const loop = useMemo(() => [...slides, slides[0]], [slides]);

  useEffect(() => {
    if (held || width <= 0) return;
    let back: ReturnType<typeof setTimeout> | undefined;
    const timer = setInterval(() => {
      const next = at.current + 1;
      at.current = next;
      scroller.current?.scrollTo({ x: next * width, animated: true });
      setIndex(next % COUNT);
      if (next >= COUNT) {
        // now on the repeated first slide: jump, unseen, to the real first slide
        back = setTimeout(() => {
          at.current = 0;
          scroller.current?.scrollTo({ x: 0, animated: false });
        }, SLIDE_MS);
      }
    }, AUTO_SECONDS * 1000);
    return () => {
      clearInterval(timer);
      if (back) clearTimeout(back);
    };
  }, [held, width, COUNT]);

  // after a swipe by hand: note where it stopped, and start moving again
  const onSwipeEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (width <= 0) return;
      let pos = Math.max(0, Math.min(COUNT, Math.round(e.nativeEvent.contentOffset.x / width)));
      if (pos >= COUNT) {
        pos = 0;
        scroller.current?.scrollTo({ x: 0, animated: false });
      }
      at.current = pos;
      setIndex(pos);
      setHeld(false);
    },
    [width, COUNT],
  );

  const open = (s: BannerSlide) => {
    track(`${name}_banner`, { slide: s.key });
    if (s.tab) router.navigate(s.href);
    else router.push(s.href);
  };

  const current = slides[index] ?? slides[0];
  const height = width > 0 ? Math.round(width / RATIO) : 124;

  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: 2 }}>
      {/* The box has no border or padding of its own, so each slide is exactly as wide as what is on screen. */}
      <View style={[styles.card, { height, backgroundColor: colors.surface }]} onLayout={(e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width))}>
        <ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScrollBeginDrag={() => setHeld(true)}
          onMomentumScrollEnd={(e) => (held ? onSwipeEnd(e) : undefined)}
          scrollEventThrottle={16}
          accessibilityRole="adjustable"
          accessibilityLabel={t("shell.banner.a11y", { n: index + 1, total: COUNT })}
        >
          {width > 0
            ? loop.map((s, i) => (
                <PressableScale key={`${s.key}-${i}`} onPress={() => open(s)} scaleTo={0.98} accessibilityRole="button" accessibilityLabel={`${s.title}. ${s.body}. ${s.button}`} testID={i < COUNT ? `${name}-slide-${s.key}` : undefined} style={{ width, height, justifyContent: "center" }}>
                  {s.image ? (
                    <Image source={s.image} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="right" accessibilityIgnoresInvertColors />
                  ) : (
                    // no picture yet: a soft wash of the slide's colour with its icon on the right
                    <>
                      {/* a white base, so the slide is light (and its dark words readable) in dark mode too */}
                      <View style={[StyleSheet.absoluteFill, { backgroundColor: "#FFFFFF" }]} />
                      <GradientFill from={wash(s.accent, 0.2)} to={wash(s.accent, 0.04)} horizontal />
                      <View style={[styles.art, { backgroundColor: wash(s.accent, 0.14) }]} pointerEvents="none">
                        <Ionicons name={s.icon ?? "sparkles"} size={34} color={s.accent} />
                      </View>
                    </>
                  )}
                  <View style={styles.copy}>
                    <Text variant="h3" color={INK} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                      {s.title}
                    </Text>
                    <Text variant="caption" color={INK_MUTED} numberOfLines={2} style={{ marginTop: 2 }}>
                      {s.body}
                    </Text>
                    <View style={[styles.cta, { backgroundColor: s.accent }]}>
                      <Text variant="caption" color={s.accentText ?? "#FFFFFF"} weight="semibold">
                        {s.button}
                      </Text>
                      <Ionicons name="arrow-forward" size={13} color={s.accentText ?? "#FFFFFF"} />
                    </View>
                  </View>
                </PressableScale>
              ))
            : null}
        </ScrollView>
      </View>
      <View style={styles.dots} pointerEvents="none">
        {slides.map((s, i) => (
          <View key={s.key} style={[styles.dot, { width: i === index ? 16 : 6, backgroundColor: i === index ? current.accent : colors.borderStrong }]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, overflow: "hidden" },
  // the words keep to the picture's empty left half
  copy: { width: "46%", paddingLeft: 16 },
  cta: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 5, paddingHorizontal: 12, height: 30, borderRadius: 15, marginTop: 10 },
  art: { position: "absolute", right: 22, top: "50%", marginTop: -36, width: 72, height: 72, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  dots: { flexDirection: "row", justifyContent: "center", gap: 5, paddingTop: 8 },
  dot: { height: 6, borderRadius: 3 },
});
