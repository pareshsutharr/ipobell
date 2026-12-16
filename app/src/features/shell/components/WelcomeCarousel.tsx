// The welcome screen's feature carousel, filling the space between the logo and the sign-in sheet. Each slide is
// one large icon, a short title and one line: business first (personal KPI dashboard, own company tracking, live
// peer compare, growth analysis, industry news, readiness score), then a call with our IPO experts,
// and the investor side last.
// Slides change by themselves every few seconds and come in from the right; a finger on them pauses; swiping
// works too. With "reduce motion" switched on, the slides only change by hand.
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, ScrollView, StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";

import { Text } from "@/components/ui/Text";
import { ROLE_GOLD } from "@/features/shell/components/RoleIcons";
import { useT, type TranslationKey } from "@/lib/i18n";
import { palette } from "@/lib/theme/tokens";

type Key = "kpi" | "tracking" | "peers" | "growth" | "news" | "readiness" | "expert" | "investor";

interface Slide {
  key: Key;
  title: TranslationKey;
  body: TranslationKey;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  investor?: boolean;
}

export const WELCOME_SLIDES: Slide[] = [
  { key: "kpi", title: "slide.kpi.title", body: "slide.kpi.body", icon: "speedometer-outline" },
  { key: "tracking", title: "slide.tracking.title", body: "slide.tracking.body", icon: "bar-chart-outline" },
  { key: "peers", title: "slide.peers.title", body: "slide.peers.body", icon: "git-compare-outline" },
  { key: "growth", title: "slide.growth.title", body: "slide.growth.body", icon: "trending-up-outline" },
  { key: "news", title: "slide.news.title", body: "slide.news.body", icon: "newspaper-outline" },
  { key: "readiness", title: "slide.readiness.title", body: "slide.readiness.body", icon: "ribbon-outline" },
  { key: "expert", title: "slide.expert.title", body: "slide.expert.body", icon: "call-outline" },
  { key: "investor", title: "slide.investor.title", body: "slide.investor.body", icon: "notifications-outline", investor: true },
];

const AUTO_MS = 4500;
const SLIDE_MS = 450;

export function WelcomeCarousel({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const [still, setStill] = useState(false);
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const at = useRef(0);
  const COUNT = WELCOME_SLIDES.length;
  // the first slide is repeated at the end, so going from the last back to the first also comes from the right
  const loop = useMemo(() => [...WELCOME_SLIDES, WELCOME_SLIDES[0]], []);
  const width = size.w;

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setStill(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setStill);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (held || still || width <= 0) return;
    let back: ReturnType<typeof setTimeout> | undefined;
    const timer = setInterval(() => {
      const next = at.current + 1;
      at.current = next;
      scroller.current?.scrollTo({ x: next * width, animated: true });
      setIndex(next % COUNT);
      if (next >= COUNT) {
        back = setTimeout(() => {
          at.current = 0;
          scroller.current?.scrollTo({ x: 0, animated: false });
        }, SLIDE_MS);
      }
    }, AUTO_MS);
    return () => {
      clearInterval(timer);
      if (back) clearTimeout(back);
    };
  }, [held, still, width, COUNT]);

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

  const current = WELCOME_SLIDES[index] ?? WELCOME_SLIDES[0];

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }} onLayout={(e: LayoutChangeEvent) => setSize({ w: Math.round(e.nativeEvent.layout.width), h: Math.round(e.nativeEvent.layout.height) })}>
        {size.w > 0 && size.h > 0 ? (
          <ScrollView
            ref={scroller}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScrollBeginDrag={() => setHeld(true)}
            onMomentumScrollEnd={(e) => (held ? onSwipeEnd(e) : undefined)}
            scrollEventThrottle={16}
            accessibilityRole="adjustable"
            accessibilityLabel={`${t(current.title)}. ${t(current.body)}. ${index + 1} / ${COUNT}`}
          >
            {loop.map((s, i) => (
              <View key={`${s.key}-${i}`} style={{ width: size.w, height: size.h }} testID={i < COUNT ? `welcome-slide-${s.key}` : undefined}>
                <SlideBody slide={s} compact={compact} />
              </View>
            ))}
          </ScrollView>
        ) : null}
      </View>
      <View style={[styles.dots, { marginBottom: compact ? 10 : 14 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {WELCOME_SLIDES.map((s, i) => (
          <View key={s.key} style={[styles.dot, i === index ? styles.dotOn : null, { backgroundColor: i === index ? (s.investor ? palette.blueBright : ROLE_GOLD) : "rgba(255,255,255,0.28)" }]} />
        ))}
      </View>
    </View>
  );
}

function SlideBody({ slide, compact }: { slide: Slide; compact: boolean }) {
  const t = useT();
  const inv = slide.investor === true;
  const accent = inv ? palette.blueBright : ROLE_GOLD;
  const words = (
    <View style={{ gap: compact ? 6 : 8, alignItems: "center", minHeight: compact ? 150 : 180 }}>
      <View style={[styles.tag, { backgroundColor: inv ? "rgba(96,165,250,0.16)" : "rgba(245,183,49,0.14)" }]}>
        <Text variant="caption" weight="bold" color={accent} style={{ fontSize: 10.5, letterSpacing: 0.6 }}>
          {t(inv ? "slide.forInvestors" : "slide.forBusiness").toUpperCase()}
        </Text>
      </View>
      <Text variant="h2" color={palette.white} numberOfLines={2} style={{ fontSize: compact ? 21 : 26, lineHeight: compact ? 27 : 32, textAlign: "center" }}>
        {t(slide.title)}
      </Text>
      <Text variant="body" color="rgba(255,255,255,0.72)" numberOfLines={3} style={{ fontSize: compact ? 13 : 15, lineHeight: compact ? 18 : 22, textAlign: "center", maxWidth: 340 }}>
        {t(slide.body)}
      </Text>
    </View>
  );
  const ring = compact ? 128 : 168;
  return (
    <View style={[styles.slide, styles.center, { gap: compact ? 22 : 32 }]}>
      <View
        style={[styles.ring, { width: ring, height: ring, borderRadius: ring / 2, borderColor: inv ? "rgba(96,165,250,0.18)" : "rgba(245,183,49,0.16)" }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={[styles.disc, { width: ring * 0.62, height: ring * 0.62, borderRadius: ring * 0.31, backgroundColor: accent }]}>
          <Ionicons name={slide.icon} size={compact ? 36 : 46} color={palette.navy950} />
        </View>
      </View>
      {words}
    </View>
  );
}

const styles = StyleSheet.create({
  slide: { flex: 1, paddingHorizontal: 20 },
  center: { justifyContent: "center", alignItems: "center", paddingBottom: 8 },
  ring: { borderWidth: 1, backgroundColor: "rgba(255,255,255,0.04)", alignItems: "center", justifyContent: "center" },
  disc: { alignItems: "center", justifyContent: "center" },
  tag: { alignSelf: "center", paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  dots: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 5, marginTop: 10 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotOn: { width: 18 },
});
