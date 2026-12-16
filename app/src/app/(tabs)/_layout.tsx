import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Redirect, router, Tabs, useGlobalSearchParams, usePathname, useSegments, type Href } from "expo-router";
import React, { useEffect } from "react";
import { Platform, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { startsOnBusiness } from "@/features/business/startScreen";
import { takeBrief } from "@/features/onboarding/brief";
import { readSaved } from "@/features/onboarding/store";
import { usePerspective } from "@/features/perspective/store";
import { useAuth } from "@/lib/auth/store";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

// Content height of the tab bar (icon + label). The system navigation bar inset is added on top, so the bar
// is never covered by Android's 3-button navigation (≈48dp) or the gesture pill (≈16–24dp), nor the iPhone home bar.
const TAB_BAR_CONTENT_HEIGHT = Platform.OS === "android" ? 58 : Platform.OS === "web" ? 60 : 50;

const INVESTOR_ORDER = ["(home)", "(news)", "(watchlist)", "(allotment)", "(business)", "(mybusiness)", "(profile)"] as const;
const BUSINESS_ORDER = ["(mybusiness)", "(business)", "(home)", "(news)", "(watchlist)", "(allotment)", "(profile)"] as const;

/** Only the first time the tabs are shown after the app is opened. */
let openedOnce = false;

export default function TabsLayout() {
  const { colors, fonts } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const authStatus = useAuth((s) => s.status);
  const session = useAuth((s) => s.session);
  const hydrated = usePerspective((s) => s.hydrated);
  const role = usePerspective((s) => s.role);
  const perspective = usePerspective((s) => s.perspective);

  // The Investor | Business switch decides which tools are on the bar, and in what order.
  const business = perspective === "business";

  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const segments = useSegments();
  const ready = authStatus !== "loading" && hydrated && Boolean(session) && Boolean(role);
  useEffect(() => {
    if (!ready || openedOnce) return;
    openedOnce = true;
    // The morning brief, once a day, over whatever screen the app opens on. Only after the setup was done or skipped,
    // and only when the app was opened at its start (not from a link to a page).
    const userId = session?.user.id ?? null;
    const atStart = pathname === "/" || pathname === "/my-business";
    if (userId && atStart) {
      void readSaved(userId, business ? "business" : "investor")
        .then(async (s) => (s?.done && (await takeBrief(userId)) ? setTimeout(() => router.push("/brief"), 450) : undefined))
        .catch(() => undefined);
    }
    if (startsOnBusiness(pathname, perspective, params)) {
      setTimeout(() => router.navigate("/my-business"), 0);
      return;
    }
    // Web: a page shared by several tabs (an IPO, an insight, the calendar…) opened from a link or a refresh lands
    // in the alphabetically first tab, Allotment. Show it in the tab the person would have opened it from instead,
    // so the right tab is lit and Back leads to its list. The address stays the same.
    const sharedGroup = segments[1] as string | undefined;
    if (Platform.OS === "web" && sharedGroup === "(allotment)" && pathname !== "/allotment") {
      const target = `/(tabs)/${business ? "(business)" : "(home)"}${pathname}${window.location.search}`;
      setTimeout(() => router.replace(target as Href), 0);
    }
  }, [ready, pathname, perspective, params, segments, business, session]);

  if (authStatus === "loading" || !hydrated) return null;
  if (!session) return <Redirect href="/welcome" />;
  if (!role) return <Redirect href="/choose-role" />;

  const icon = (on: keyof typeof Ionicons.glyphMap, off: keyof typeof Ionicons.glyphMap) =>
    function TabIcon({ color, focused }: { color: unknown; focused: boolean }) {
      return <Ionicons name={focused ? on : off} size={23} color={String(color)} />;
    };

  const screens = {
    "(home)": <Tabs.Screen key="(home)" name="(home)" options={{ title: t("tabs.ipos"), tabBarIcon: icon("pulse", "pulse-outline") }} />,
    "(mybusiness)": <Tabs.Screen key="(mybusiness)" name="(mybusiness)" options={{ title: t("tabs.myBusiness"), tabBarIcon: ({ color, focused }) => <MaterialCommunityIcons name={focused ? "view-dashboard" : "view-dashboard-outline"} size={23} color={String(color)} />, ...(business ? {} : { href: null }) }} />,
    "(news)": <Tabs.Screen key="(news)" name="(news)" options={{ title: t("tabs.news"), tabBarIcon: icon("newspaper", "newspaper-outline") }} />,
    // Not in the bottom bar. The watchlist is a page inside the other tabs now, opened from the bookmark icon at the
    // top of the IPO list and from Profile; this entry only keeps the old group from showing a button.
    "(watchlist)": <Tabs.Screen key="(watchlist)" name="(watchlist)" options={{ title: t("tabs.watchlist"), href: null }} />,
    // A business owner reaches allotment from Profile. Only its button is hidden, not with `href: null`: that also
    // stopped shared pages (calendar, IPO, readiness…) opening from a link or a refresh in the Business view.
    "(allotment)": <Tabs.Screen key="(allotment)" name="(allotment)" options={{ title: t("tabs.allotment"), tabBarIcon: icon("ribbon", "ribbon-outline"), ...(business ? { tabBarButton: () => null, tabBarItemStyle: { display: "none" } } : {}) }} />,
    "(business)": <Tabs.Screen key="(business)" name="(business)" options={{ title: t("tabs.getListed"), tabBarIcon: icon("business", "business-outline") }} />,
    "(profile)": <Tabs.Screen key="(profile)" name="(profile)" options={{ title: t("tabs.profile"), tabBarIcon: icon("person", "person-outline") }} />,
  };

  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        // A typed reply sits right on the keyboard, not on a tab bar pushed up with it.
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.brandDeep,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.tabBar,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: TAB_BAR_CONTENT_HEIGHT + insets.bottom,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 10.5, marginBottom: Platform.OS === "ios" ? 0 : Platform.OS === "web" ? 6 : 4, ...(Platform.OS === "web" ? { lineHeight: 14, flexShrink: 0 } : {}) },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      {(business ? BUSINESS_ORDER : INVESTOR_ORDER).map((name) => screens[name])}
    </Tabs>
  );
}
