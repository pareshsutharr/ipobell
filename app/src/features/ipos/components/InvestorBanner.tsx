// The banner under the home header in the Investor view: three slides, each opening one thing the app does for an
// investor.
//   1. Custom alerts      → notification settings (calendar, allotment, listing and GMP alerts)
//   2. Allotment check    → the Allotment tab (for the person and their family)
//   3. News and updates   → the News tab
// The Business view shows BusinessBanner in the same place.
import React from "react";

import { BannerCarousel, type BannerSlide } from "@/features/shell/components/BannerCarousel";

export const INVESTOR_SLIDES: BannerSlide[] = [
  { key: "alerts", image: require("../../../../assets/banners/investor-alerts.jpg"), accent: "#1E5BD8", title: "Get your custom alerts", body: "IPO dates, allotment, listing and Expected Premium", button: "Set alerts", href: "/notifications", tab: false },
  { key: "allotment", image: require("../../../../assets/banners/investor-allotment.jpg"), accent: "#0F8A5F", title: "Check IPO allotment", body: "For you and your family, in one place", button: "Check now", href: "/allotment", tab: true },
  { key: "news", image: require("../../../../assets/banners/investor-news.jpg"), accent: "#0F2D52", title: "IPO news and updates", body: "The latest on every IPO, as it happens", button: "Read news", href: "/headlines", tab: true },
];

export function InvestorBanner() {
  return <BannerCarousel slides={INVESTOR_SLIDES} name="investor" />;
}
