// The banner under the home header in the Business view: four slides, each opening one thing the app does for a
// business owner.
//   1. IPO Readiness Score → the readiness check (the slide shows the saved score or progress once it is started)
//   2. Talk to an expert   → book a call with the Be IPO Ready team
//   3. Plan your IPO       → the issue size calculator
//   4. Check eligibility   → the eligibility check
// The Investor view shows InvestorBanner in the same place.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";

import { readinessBandText, scoreReadiness, type ReadinessAnswers, type ReadinessResult } from "@/features/business/tools";
import { BannerCarousel, type BannerSlide } from "@/features/shell/components/BannerCarousel";
import { useT, type TranslationKey } from "@/lib/i18n";

const READINESS_KEY = "ipobell.business.readiness.v1";

function useSavedReadiness(): ReadinessResult | null {
  const [result, setResult] = useState<ReadinessResult | null>(null);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      AsyncStorage.getItem(READINESS_KEY)
        .then((raw) => {
          if (!alive || !raw) return;
          const saved = JSON.parse(raw) as { answers?: ReadinessAnswers };
          const answers = saved.answers ?? {};
          if (Object.values(answers).some((v) => v !== undefined)) setResult(scoreReadiness(answers));
          else setResult(null);
        })
        .catch(() => undefined);
      return () => {
        alive = false;
      };
    }, []),
  );
  return result;
}

const GOLD = "#C99A2E";
const DARK = "#1E1A12";

export const BUSINESS_SLIDES: BannerSlide[] = [
  { key: "readiness", image: require("../../../../assets/banners/business-readiness.jpg"), icon: "speedometer", accent: GOLD, accentText: DARK, title: "Is your company IPO-ready?", body: "20 questions · 8 minutes · free score", button: "Check my score", href: "/business/readiness", tab: false },
  { key: "expert", image: require("../../../../assets/banners/business-expert.jpg"), icon: "call", accent: GOLD, accentText: DARK, title: "Talk to an IPO expert", body: "Book a call with the Be IPO Ready team", button: "Book a call", href: "/business/book-call", tab: false },
  { key: "plan", image: require("../../../../assets/banners/business-plan.jpg"), icon: "calculator", accent: GOLD, accentText: DARK, title: "Plan your IPO", body: "How much to raise and what it will cost", button: "Open calculator", href: "/business/issue-size", tab: false },
  { key: "eligibility", image: require("../../../../assets/banners/business-eligibility.jpg"), icon: "shield-checkmark", accent: GOLD, accentText: DARK, title: "Can your company list?", body: "Check the SME and Mainboard rules in 2 minutes", button: "Check eligibility", href: "/business/eligibility", tab: false },
];

export function BusinessBanner() {
  const t = useT();
  const r = useSavedReadiness();
  // once the readiness check is started, its slide shows where the person stands
  const slides = useMemo(() => {
    const words = (key: string): Pick<BannerSlide, "title" | "body" | "button"> => ({
      title: t(`businessTools.banner.${key}.title` as TranslationKey),
      body: t(`businessTools.banner.${key}.body` as TranslationKey),
      button: t(`businessTools.banner.${key}.button` as TranslationKey),
    });
    const all = BUSINESS_SLIDES.map((s) => ({ ...s, ...words(s.key) }));
    if (!r) return all;
    const done = r.answered === r.total;
    const mine: BannerSlide = {
      ...all[0],
      title: done ? t("businessTools.banner.done", { band: readinessBandText(t, r.band, "title") }) : t("businessTools.banner.finish"),
      body: done ? t("businessTools.banner.scored", { pct: r.percent }) : t("businessTools.banner.answered", { n: r.answered, total: r.total }),
      button: done ? t("businessTools.banner.seeReport") : t("businessTools.banner.continue"),
    };
    return [mine, ...all.slice(1)];
  }, [r, t]);
  return <BannerCarousel slides={slides} name="business" />;
}
