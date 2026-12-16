// "Get Listed" tab — the Be IPO Ready advisory tools for business owners, CFOs and promoters:
// readiness score, eligibility check, issue size & cost estimators, SME listing checklist, and a
// call-back form. Everything here is lead generation for the advisory business.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { Button, Card, PressableScale, Screen, Text } from "@/components/ui";
import { ToolCard } from "@/features/business/components/Fields";
import { CaseStudies } from "@/features/business/components/CaseStudies";
import { InterestCard } from "@/features/business/components/InterestCard";
import { LeadForm } from "@/features/business/components/LeadForm";
import { topicForSector } from "@/features/news/topics";
import { BusinessProfilePrompt } from "@/features/onboarding/ProfilePrompt";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { IndustryStory } from "@/features/stories/IndustryStory";
import { useOnboardingStatus } from "@/features/onboarding/useOnboarding";
import { openExternal } from "@/lib/analytics";
import { useUserId } from "@/lib/auth/hooks";
import { env } from "@/lib/env";
import { useT, type TranslationKey } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";
import { palette } from "@/lib/theme/tokens";

// `title` is the English name used for analytics; the screen shows the translated `titleKey` / `bodyKey`.
const SERVICES: { icon: keyof typeof Ionicons.glyphMap; title: string; titleKey: TranslationKey; bodyKey: TranslationKey; url: string }[] = [
  { icon: "cash-outline", title: "Fundraising & growth capital", titleKey: "businessTools.hub.svc.fund.title", bodyKey: "businessTools.hub.svc.fund.body", url: "https://beipoready.com/services/fund-raising" },
  { icon: "construct-outline", title: "Pre-IPO advisory", titleKey: "businessTools.hub.svc.preIpo.title", bodyKey: "businessTools.hub.svc.preIpo.body", url: "https://beipoready.com/services/pre-ipo-advisory" },
  { icon: "trending-up-outline", title: "SME IPO advisory", titleKey: "businessTools.hub.svc.sme.title", bodyKey: "businessTools.hub.svc.sme.body", url: env.links.smeAdvisory },
  { icon: "pie-chart-outline", title: "Valuation & restructuring", titleKey: "businessTools.hub.svc.valuation.title", bodyKey: "businessTools.hub.svc.valuation.body", url: "https://beipoready.com/services/valuation-corporate-restructuring" },
];

export default function BusinessScreen() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const min = (n: number) => t("businessTools.common.minutes", { n });
  const open = (url: string, label?: string) => openExternal(url, label);
  const sectorTopic = topicForSector(useOnboardingStatus(useUserId(), "business").saved?.answers.sector);

  return (
    <Screen>
      <PageHeader title={t("tabs.getListed")} subtitle={t("businessTools.hub.subtitle")} noBack />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.xl }} keyboardShouldPersistTaps="handled">
        <IndustryStory />
        <BusinessProfilePrompt />

        {/* Hero */}
        <View style={[styles.hero, { borderRadius: radius.lg, backgroundColor: colors.hero }]}>
          <Text variant="overline" color={palette.gold}>
            {t("businessTools.hub.hero.overline")}
          </Text>
          <Text variant="h1" color={palette.white} style={{ marginTop: 8 }}>
            {t("businessTools.hub.hero.title")}
          </Text>
          <Text variant="bodySm" color="rgba(255,255,255,0.72)" style={{ marginTop: 10 }}>
            {t("businessTools.hub.hero.body")}
          </Text>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 18, flexWrap: "wrap" }}>
            <Button title={t("businessTools.hub.hero.checkReadiness")} icon="speedometer-outline" variant="gold" textColor={palette.white} onPress={() => router.push("/business/readiness")} />
            <Button title={t("businessTools.hub.hero.bookCall")} variant="secondary" textColor={palette.white} style={{ borderColor: "rgba(255,255,255,0.55)" }} onPress={() => router.push("/business/book-call")} />
          </View>
        </View>

        {/* The owner's own numbers come first: this is what they return for every month. */}
        <View style={{ gap: 10 }}>
          <Text variant="overline" color="textFaint">
            {t("businessTools.hub.runBusiness")}
          </Text>
          <ToolCard icon="grid-outline" title={t("businessTools.hub.dashboard.title")} subtitle={t("businessTools.hub.dashboard.subtitle")} meta={t("businessTools.hub.dashboard.meta")} tone="primary" badge={t("businessTools.hub.badge.new")} onPress={() => router.navigate("/my-business")} />
        </View>

        {/* Tools */}
        <View style={{ gap: 10 }}>
          <Text variant="overline" color="textFaint">
            {t("businessTools.hub.freeTools")}
          </Text>
          <ToolCard icon="speedometer-outline" title={t("businessTools.hub.readiness.title")} subtitle={t("businessTools.hub.readiness.subtitle")} meta={t("businessTools.hub.readiness.meta")} tone="primary" badge={t("businessTools.hub.badge.startHere")} onPress={() => router.push("/business/readiness")} />
          <ToolCard icon="git-compare-outline" title={t("businessTools.hub.eligibility.title")} subtitle={t("businessTools.hub.eligibility.subtitle")} meta={min(5)} tone="sme" onPress={() => router.push("/business/eligibility")} />
          <ToolCard icon="calculator-outline" title={t("businessTools.hub.issueSize.title")} subtitle={t("businessTools.hub.issueSize.subtitle")} meta={min(1)} tone="gain" onPress={() => router.push("/business/issue-size")} />
          <ToolCard icon="receipt-outline" title={t("businessTools.hub.issueCost.title")} subtitle={t("businessTools.hub.issueCost.subtitle")} meta={min(1)} tone="warning" onPress={() => router.push("/business/issue-cost")} />
          <ToolCard icon="checkbox-outline" title={t("businessTools.hub.checklist.title")} subtitle={t("businessTools.hub.checklist.subtitle")} meta={t("businessTools.hub.checklist.meta")} tone="info" onPress={() => router.push("/business/checklist")} />
          <ToolCard icon="stats-chart-outline" title={t("businessTools.hub.valuation.title")} subtitle={t("businessTools.hub.valuation.subtitle")} meta={min(1)} tone="gain" onPress={() => router.push("/business/valuation")} />
          <ToolCard icon="people-outline" title={t("businessTools.hub.peers.title")} subtitle={t("businessTools.hub.peers.subtitle")} meta={min(2)} tone="info" onPress={() => router.push("/business/peers")} />
          <ToolCard icon="document-text-outline" title={t("businessTools.hub.health.title")} subtitle={t("businessTools.hub.health.subtitle")} meta={t("businessTools.hub.health.meta")} tone="sme" onPress={() => router.push("/business/health-check")} />
          <ToolCard icon="bar-chart-outline" title={t("businessTools.hub.tracker.title")} subtitle={t("businessTools.hub.tracker.subtitle")} meta={t("businessTools.hub.tracker.meta")} tone="primary" onPress={() => router.push("/business/tracker")} />
          <ToolCard icon="newspaper-outline" title={t("businessTools.hub.news.title")} subtitle={t("businessTools.hub.news.subtitle")} meta={t("businessTools.hub.news.meta")} tone="info" onPress={() => router.push(sectorTopic ? { pathname: "/news", params: { topic: sectorTopic } } : "/news")} />
          <ToolCard icon="pie-chart-outline" title={t("businessTools.hub.sectors.title")} subtitle={t("businessTools.hub.sectors.subtitle")} meta={t("businessTools.hub.sectors.meta")} tone="mainboard" onPress={() => router.push("/sectors")} />
        </View>

        {/* Why SME IPO */}
        <View style={{ gap: 10 }}>
          <Text variant="overline" color="textFaint">
            {t("businessTools.hub.whyList")}
          </Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Stat icon="wallet-outline" title={t("businessTools.hub.why.capital.title")} body={t("businessTools.hub.why.capital.body")} />
            <Stat icon="ribbon-outline" title={t("businessTools.hub.why.credibility.title")} body={t("businessTools.hub.why.credibility.body")} />
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Stat icon="swap-horizontal-outline" title={t("businessTools.hub.why.liquidity.title")} body={t("businessTools.hub.why.liquidity.body")} />
            <Stat icon="shield-checkmark-outline" title={t("businessTools.hub.why.governance.title")} body={t("businessTools.hub.why.governance.body")} />
          </View>
        </View>

        {/* Case studies written by the team in the admin panel */}
        <CaseStudies />

        {/* Services */}
        <View style={{ gap: 10 }}>
          <Text variant="overline" color="textFaint">
            {t("businessTools.hub.whatWeDo")}
          </Text>
          <Card padding={0}>
            {SERVICES.map((s, i) => (
              <PressableScale key={s.title} onPress={() => open(s.url, s.title)} accessibilityRole="link" scaleTo={0.99} style={[styles.service, i < SERVICES.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
                <View style={[styles.serviceIcon, { backgroundColor: colors.brandSoft, borderRadius: radius.md }]}>
                  <Ionicons name={s.icon} size={18} color={colors.brand} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="title">{t(s.titleKey)}</Text>
                  <Text variant="caption" color="textMuted" style={{ marginTop: 2 }}>
                    {t(s.bodyKey)}
                  </Text>
                </View>
                <Ionicons name="open-outline" size={16} color={colors.textFaint} />
              </PressableScale>
            ))}
          </Card>
        </View>

        {/* Fundraising / pre-IPO / IPO interest */}
        <InterestCard />

        {/* Lead form */}
        <LeadForm source="business-hub" title={t("businessTools.hub.lead.title")} subtitle={t("businessTools.hub.lead.subtitle")} cta={t("businessTools.hub.lead.cta")} showMessage />

        <View style={{ gap: 6 }}>
          <Text variant="caption" color="textFaint">
            {env.brand.name} / Jainam Capital Advisors · {env.brand.address}
          </Text>
          <Text variant="caption" color="textFaint">
            {t("businessTools.hub.disclaimer")}
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

function Stat({ icon, title, body }: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string }) {
  const { colors } = useTheme();
  return (
    <Card style={{ flex: 1, gap: 6 }} padding={14}>
      <Ionicons name={icon} size={20} color={colors.primary} />
      <Text variant="title">{title}</Text>
      <Text variant="caption" color="textMuted">
        {body}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: { padding: 20 },
  service: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  serviceIcon: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
});
