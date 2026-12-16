// "What are you planning?" on the Get Listed tab: fundraising, a pre-IPO round or an IPO. The choice travels with
// the enquiry (payload "Interest" and the first line of the message), so the team knows what the call is about.
import React, { useState } from "react";
import { View } from "react-native";

import { Card, Text } from "@/components/ui";
import { PillChoice, type Option } from "@/features/business/components/Fields";
import { LeadForm } from "@/features/business/components/LeadForm";
import { INTEREST_TYPES, interestLead, type InterestType } from "@/features/business/interest";
import { useT } from "@/lib/i18n";

export function InterestCard() {
  const t = useT();
  const [interest, setInterest] = useState<InterestType>("fundraising");
  // message and payload go to the team in English; what the person reads is translated
  const lead = interestLead(interest);
  const OPTIONS: Option<InterestType>[] = INTEREST_TYPES.map((x) => ({ value: x.value, label: t(`businessTools.int.${x.value}.label`) }));
  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 12 }}>
        <Text variant="h3">{t("businessTools.int.heading")}</Text>
        <Text variant="bodySm" color="textMuted">
          {t("businessTools.int.body")}
        </Text>
        <PillChoice options={OPTIONS} value={interest} onChange={setInterest} />
        <Text variant="caption" color="textMuted">
          {t(`businessTools.int.${interest}.blurb`)}
        </Text>
      </Card>
      {/* key: a different interest is a different enquiry, so the "sent" state does not carry over */}
      <LeadForm key={interest} source="business-hub" title={t(`businessTools.int.${interest}.title`)} subtitle={t("businessTools.int.subtitle")} cta={t("businessTools.common.requestCall")} message={lead.message} payload={lead.payload} showMessage />
    </View>
  );
}
