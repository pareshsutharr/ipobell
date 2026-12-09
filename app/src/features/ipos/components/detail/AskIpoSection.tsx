// "Ask about this IPO" on every IPO page: tap a ready question, or open the chat and type your own.
import { router } from "expo-router";
import React from "react";
import { StyleSheet, View } from "react-native";

import { Button, FilterChip, Section } from "@/components/ui";
import { CHAT_NOTICE_SHORT, SUGGESTED_QUESTIONS } from "@/features/ipos/ask";
import type { Ipo } from "@/features/ipos/types";

const SHOWN = 4;

export function AskIpoSection({ ipo }: { ipo: Ipo }) {
  const open = (q?: string) => router.push({ pathname: "/ask-drhp", params: q ? { slug: ipo.slug, q } : { slug: ipo.slug } });
  return (
    <Section title="Ask about this IPO" subtitle={CHAT_NOTICE_SHORT}>
      <View style={styles.chips}>
        {SUGGESTED_QUESTIONS.slice(0, SHOWN).map((q) => (
          <FilterChip key={q} label={q} onPress={() => open(q)} />
        ))}
      </View>
      <Button title="Ask your own question" icon="chatbubble-ellipses-outline" size="sm" variant="secondary" onPress={() => open()} style={styles.own} />
    </Section>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  own: { marginTop: 12 },
});
