// The banner under the home header in the Investor view: three slides, each opening one thing the app does for an
// investor.
//   1. Custom alerts      → notification settings (calendar, allotment, listing and GMP alerts)
//   2. Allotment check    → the Allotment tab (for the person and their family)
//   3. News and updates   → the News tab
// The Business view shows BusinessBanner in the same place.
import React, { useMemo } from "react";

import { english } from "@/features/ipos/countdownText";
import { BannerCarousel, type BannerSlide } from "@/features/shell/components/BannerCarousel";
import { useT, type Translate } from "@/lib/i18n";

/** The three slides, worded in the person's language. */
export function investorSlides(t: Translate = english): BannerSlide[] {
  return [
    { key: "alerts", image: require("../../../../assets/banners/investor-alerts.jpg"), accent: "#1E5BD8", title: t("ipoList.banner.alertsTitle"), body: t("ipoList.banner.alertsBody"), button: t("ipoList.banner.alertsButton"), href: "/notifications", tab: false },
    { key: "allotment", image: require("../../../../assets/banners/investor-allotment.jpg"), accent: "#0F8A5F", title: t("ipoList.banner.allotTitle"), body: t("ipoList.banner.allotBody"), button: t("ipoList.banner.allotButton"), href: "/allotment", tab: true },
    { key: "news", image: require("../../../../assets/banners/investor-news.jpg"), accent: "#0F2D52", title: t("ipoList.banner.newsTitle"), body: t("ipoList.banner.newsBody"), button: t("ipoList.banner.newsButton"), href: "/headlines", tab: true },
  ];
}

export const INVESTOR_SLIDES: BannerSlide[] = investorSlides();

export function InvestorBanner() {
  const t = useT();
  const slides = useMemo(() => investorSlides(t), [t]);
  return <BannerCarousel slides={slides} name="investor" />;
}
