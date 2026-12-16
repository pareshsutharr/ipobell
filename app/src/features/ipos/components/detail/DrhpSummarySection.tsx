// DRHP summary on the IPO page: the one-page summary, a longer one behind "Read the full summary", where the
// money goes, the risks the document states, and the document itself. Written by the team in the admin panel
// from the uploaded offer document and shown only once published. Page references open the PDF at that page.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { PressableScale, Section, Text } from "@/components/ui";
import { useDrhpSummary, useUploadedDocuments } from "@/features/ipos/hooks";
import { DOC_TITLE, documentUrl, referenceDocument, sortDocuments, splitPageRefs, summaryBlocks, type UploadedDocument } from "@/features/ipos/summary";
import type { Ipo } from "@/features/ipos/types";
import { openExternal, track } from "@/lib/analytics";
import { env } from "@/lib/env";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/ThemeProvider";

/** A paragraph whose "(p. 87)" references open the document at that page. */
function Paragraph({ text, doc, muted }: { text: string; doc: UploadedDocument | null; muted?: boolean }) {
  const t = useT();
  return (
    <Text variant="bodySm" color={muted ? "textMuted" : "text"} style={{ lineHeight: 21 }}>
      {splitPageRefs(text).map((part, i) =>
        part.kind === "page" && doc ? (
          <Text key={i} variant="bodySm" color="brand" onPress={() => openExternal(documentUrl(env.supabaseUrl, doc, part.page), `Offer document page ${part.page}`)} accessibilityRole="link" accessibilityLabel={t("ipoDetail.openPage", { page: part.page })}>
            {part.text}
          </Text>
        ) : (
          part.text
        ),
      )}
    </Text>
  );
}

function PageLink({ page, doc }: { page: number | null; doc: UploadedDocument | null }) {
  const t = useT();
  if (!page) return null;
  if (!doc) {
    return (
      <Text variant="caption" color="textFaint" numeric>
        {t("ipoDetail.pageShort", { page })}
      </Text>
    );
  }
  return (
    <Pressable onPress={() => openExternal(documentUrl(env.supabaseUrl, doc, page), `Offer document page ${page}`)} hitSlop={8} accessibilityRole="link" accessibilityLabel={t("ipoDetail.openPage", { page })}>
      <Text variant="caption" color="brand" numeric>
        {t("ipoDetail.pageShort", { page })}
      </Text>
    </Pressable>
  );
}

export function DrhpSummarySection({ ipo }: { ipo: Ipo }) {
  const { colors } = useTheme();
  const t = useT();
  const summary = useDrhpSummary(ipo.id).data ?? null;
  const documents = sortDocuments(useUploadedDocuments(ipo.id).data ?? []);
  const [expanded, setExpanded] = useState(false);
  if (!summary && documents.length === 0) return null;

  const ref = referenceDocument(summary, documents);
  const sourceName = ref ? (ref.docType === "drhp" ? "DRHP" : ref.docType === "rhp" ? "RHP" : t("ipoDetail.drhp.prospectus")) : t("ipoDetail.drhp.offerDocument");
  const longBlocks = summaryBlocks(summary?.longText);

  return (
    <Section title={summary ? t("ipoDetail.drhp.says", { source: sourceName }) : t("ipoDetail.drhp.offerDocs")} subtitle={summary ? t("ipoDetail.drhp.by") : undefined}>
      {summary ? (
        <View style={{ gap: 10 }}>
          {summaryBlocks(summary.shortText).map((b, i) =>
            b.kind === "heading" ? (
              <Text key={i} variant="title" style={{ marginTop: i ? 4 : 0 }}>
                {b.text}
              </Text>
            ) : (
              <Paragraph key={i} text={b.text} doc={ref} />
            ),
          )}

          {summary.useOfFunds.length ? (
            <View style={{ marginTop: 6 }}>
              <Text variant="title">{t("ipoDetail.drhp.money")}</Text>
              <View style={[styles.list, { borderTopColor: colors.border }]}>
                {summary.useOfFunds.map((f, i) => (
                  <View key={i} style={[styles.row, { borderBottomColor: colors.border }]}>
                    <Text variant="bodySm" style={{ flex: 1 }}>
                      {f.purpose}
                    </Text>
                    {f.amount ? (
                      <Text variant="numSm" numeric>
                        {f.amount}
                      </Text>
                    ) : null}
                    <PageLink page={f.page} doc={ref} />
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {summary.risks.length ? (
            <View style={{ marginTop: 6 }}>
              <Text variant="title">{t("ipoDetail.drhp.risks")}</Text>
              <View style={{ gap: 10, marginTop: 8 }}>
                {summary.risks.map((r, i) => (
                  <View key={i} style={styles.risk}>
                    <Ionicons name="alert-circle-outline" size={15} color={colors.textMuted} style={{ marginTop: 2 }} />
                    <Text variant="bodySm" style={{ flex: 1 }}>
                      {r.text}
                    </Text>
                    <PageLink page={r.page} doc={ref} />
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {longBlocks.length ? (
            <View style={{ marginTop: 4, gap: 10 }}>
              {expanded
                ? longBlocks.map((b, i) =>
                    b.kind === "heading" ? (
                      <Text key={i} variant="title" style={{ marginTop: 6 }}>
                        {b.text}
                      </Text>
                    ) : (
                      <Paragraph key={i} text={b.text} doc={ref} muted />
                    ),
                  )
                : null}
              <Pressable
                onPress={() => {
                  if (!expanded) track("drhp_summary_expand", { slug: ipo.slug });
                  setExpanded((e) => !e);
                }}
                accessibilityRole="button"
                style={styles.more}
              >
                <Text variant="label" color="brand">
                  {expanded ? t("ipoDetail.showLess") : t("ipoDetail.drhp.full")}
                </Text>
                <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={14} color={colors.brand} />
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {documents.length ? (
        <View style={{ marginTop: summary ? 14 : 0 }}>
          {documents.map((d, i) => (
            <PressableScale key={d.id} onPress={() => openExternal(documentUrl(env.supabaseUrl, d), DOC_TITLE[d.docType])} accessibilityRole="link" style={[styles.doc, { borderTopColor: colors.border }, i === 0 && summary ? { borderTopWidth: StyleSheet.hairlineWidth } : null, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth } : null]}>
              <Ionicons name="document-text-outline" size={18} color={colors.textMuted} />
              <View style={{ flex: 1 }}>
                <Text variant="bodySm">{t(`ipoDetail.docs.${d.docType}`)}</Text>
                <Text variant="caption" color="textFaint">
                  {d.pageCount ? t("ipoDetail.drhp.pdfPages", { n: d.pageCount }) : "PDF"}
                </Text>
              </View>
              <Ionicons name="open-outline" size={15} color={colors.textFaint} />
            </PressableScale>
          ))}
        </View>
      ) : null}

      {documents.length ? (
        <PressableScale onPress={() => router.push({ pathname: "/ask-drhp", params: { slug: ipo.slug } })} accessibilityRole="button" accessibilityLabel={t("ipoDetail.drhp.askA11y")} style={[styles.ask, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.brand} />
          <View style={{ flex: 1 }}>
            <Text variant="title">{t("ipoDetail.drhp.ask")}</Text>
            <Text variant="caption" color="textMuted">
              {t("ipoDetail.drhp.askSub", { source: sourceName })}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
        </PressableScale>
      ) : null}

      {summary ? (
        <Text variant="caption" color="textFaint" style={{ marginTop: 12, lineHeight: 17 }}>
          {t(ref ? "ipoDetail.drhp.noteRef" : "ipoDetail.drhp.note", { source: sourceName })}
        </Text>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  list: { marginTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  risk: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  more: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", paddingVertical: 4 },
  doc: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  ask: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, marginTop: 12 },
});
