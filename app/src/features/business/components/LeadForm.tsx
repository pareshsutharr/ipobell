// "Send to our team" — one form reused by every tool. Remembers the contact on-device, posts the
// tool's inputs/results alongside, and shows a done state with call / WhatsApp shortcuts.
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Button, Card, PressableScale, Text } from "@/components/ui";
import { Field, TextField } from "@/features/business/components/Fields";
import { leadTool } from "@/features/business/leadTool";
import { contactProblem, LeadError, normalizePhone, useSavedContact, useSubmitLead, type LeadSource } from "@/features/business/leads";
import { env } from "@/lib/env";
import { openExternal, track, type ToolName } from "@/lib/analytics";
import { useLanguage, useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

interface Props {
  source: LeadSource;
  title?: string;
  subtitle?: string;
  cta?: string;
  /** Tool inputs / results, human-readable keys. */
  payload?: Record<string, unknown>;
  message?: string;
  readinessScore?: number;
  showMessage?: boolean;
  onSent?: (id: string) => void;
  /** The tool this form belongs to, when the lead source alone does not say (several tools share "business-hub"). */
  tool?: ToolName;
}

export function LeadForm({ source, title, subtitle, cta, payload, message, readinessScore, showMessage, onSent, tool }: Props) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const english = useLanguage((s) => s.lang) === "en";
  const [contact, saveContact] = useSavedContact();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sentId, setSentId] = useState<string | null>(null);
  const submit = useSubmitLead();

  const set = (k: keyof typeof contact) => (v: string) => {
    setError(null);
    saveContact({ ...contact, [k]: k === "phone" ? normalizePhone(v) : v });
  };

  const onSend = async () => {
    const problem = contactProblem(contact);
    if (problem) {
      setError(t(`businessTools.lead.err.${problem}`));
      return;
    }
    try {
      const id = await submit.mutateAsync({
        ...contact,
        source,
        payload,
        readinessScore,
        message: [message, note.trim()].filter(Boolean).join("\n\n") || undefined,
      });
      setSentId(id);
      track("lead_submit", { source, tool: leadTool(source, tool), has_phone: Boolean(contact.phone.trim()), has_email: Boolean(contact.email.trim()), has_company: Boolean(contact.company.trim()), readiness_score: readinessScore ?? null });
      onSent?.(id);
    } catch (e) {
      // In English the server's own wording is shown, as before; in another language the app's translation of it.
      setError(e instanceof LeadError ? (english ? e.message : t(`businessTools.lead.err.${e.code}`)) : t("businessTools.lead.err.failed"));
    }
  };

  const open = (url: string, label?: string) => openExternal(url, label);

  if (sentId) {
    return (
      <Card variant="primary" style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Ionicons name="checkmark-circle" size={26} color={colors.gain} />
          <Text variant="h3" style={{ flex: 1 }}>
            {t("businessTools.lead.sent")}
          </Text>
        </View>
        <Text variant="bodySm" color="textMuted">
          {t("businessTools.lead.sentBody", { name: contact.name.trim().split(" ")[0], contact: contact.phone.trim() || contact.email.trim() })}
        </Text>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
          <Button title={t("businessTools.lead.call")} icon="call-outline" variant="dark" size="sm" onPress={() => open(env.links.support, "Call")} />
          <Button title="WhatsApp" icon="logo-whatsapp" variant="secondary" size="sm" onPress={() => open(env.links.whatsapp, "WhatsApp")} />
        </View>
      </Card>
    );
  }

  return (
    <Card style={{ gap: spacing.md }}>
      <View>
        <Text variant="h3">{title ?? t("businessTools.lead.title")}</Text>
        <Text variant="bodySm" color="textMuted" style={{ marginTop: 4 }}>
          {subtitle ?? t("businessTools.lead.subtitle")}
        </Text>
      </View>
      <Field label={t("businessTools.lead.name")} required>
        <TextField value={contact.name} onChangeText={set("name")} placeholder={t("businessTools.lead.namePh")} autoCapitalize="words" autoComplete="name" maxLength={80} />
      </Field>
      <Field label={t("businessTools.lead.company")}>
        <TextField value={contact.company} onChangeText={set("company")} placeholder={t("businessTools.lead.companyPh")} autoCapitalize="words" autoComplete="organization" maxLength={120} />
      </Field>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Field label={t("businessTools.lead.mobile")} style={{ flex: 1 }}>
          <TextField value={contact.phone} onChangeText={set("phone")} placeholder="98765 43210" keyboardType="phone-pad" autoComplete="tel" maxLength={16} />
        </Field>
        <Field label={t("businessTools.lead.email")} style={{ flex: 1.2 }}>
          <TextField value={contact.email} onChangeText={set("email")} placeholder="you@company.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" maxLength={120} />
        </Field>
      </View>
      {showMessage ? (
        <Field label={t("businessTools.lead.message")}>
          <TextField value={note} onChangeText={setNote} placeholder={t("businessTools.lead.messagePh")} multiline maxLength={1000} />
        </Field>
      ) : null}
      {error ? (
        <Text variant="caption" color="loss">
          {error}
        </Text>
      ) : null}
      <Button title={cta ?? t("businessTools.lead.cta")} iconRight="arrow-forward" variant="dark" size="lg" fullWidth loading={submit.isPending} onPress={() => void onSend()} />
      <View style={[styles.alt, { borderTopColor: colors.border }]}>
        <Text variant="caption" color="textFaint" style={{ flex: 1 }}>
          {t("businessTools.lead.direct")}
        </Text>
        <PressableScale onPress={() => open(env.links.support)} accessibilityRole="link" style={[styles.altBtn, { borderRadius: radius.sm }]}>
          <Ionicons name="call-outline" size={14} color={colors.brand} />
          <Text variant="caption" color="brand" weight="semibold">
            {env.brand.phone}
          </Text>
        </PressableScale>
        <PressableScale onPress={() => open(env.links.whatsapp)} accessibilityRole="link" style={[styles.altBtn, { borderRadius: radius.sm }]}>
          <Ionicons name="logo-whatsapp" size={14} color={colors.gain} />
          <Text variant="caption" color="gain" weight="semibold">
            WhatsApp
          </Text>
        </PressableScale>
      </View>
      <Text variant="caption" color="textFaint">
        {t("businessTools.lead.privacy")}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  alt: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  altBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
});
