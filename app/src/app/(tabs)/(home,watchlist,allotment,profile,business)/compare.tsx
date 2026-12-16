// Compare two or three IPOs. Two steps: choose the IPOs, then press Compare to see them side by side.
// Open with /compare?slugs=a,b to go straight to the result. Figures are shown as reported; nothing is ranked.
import { Ionicons } from "@expo/vector-icons";
import { useQueries } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";

import { Button, Disclaimer, EmptyState, PressableScale, Screen, Skeleton, Text } from "@/components/ui";
import { fetchFinancials, fetchIpo } from "@/features/ipos/api";
import { addSlug, buildComparison, canCompare, columnWidth, compareButtonLabel, MAX_COMPARE, parseSlugs, removeSlug, slotHint, type CompareItem } from "@/features/ipos/compare";
import { boardLabel, CompanyLogo } from "@/features/ipos/components/IpoBits";
import { useIpos, useIpoSearch } from "@/features/ipos/hooks";
import type { Ipo, IpoListItem } from "@/features/ipos/types";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { track } from "@/lib/analytics";
import { useT } from "@/lib/i18n";
import { qk } from "@/lib/query";
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function CompareScreen() {
  const { colors, spacing, radius, typography } = useTheme();
  const { width } = useWindowDimensions();
  const t = useT();
  const params = useLocalSearchParams<{ slugs?: string }>();
  const [slugs, setSlugs] = useState<string[]>(() => parseSlugs(params.slugs));
  // A link with two or more IPOs opens the result at once; otherwise the person chooses first.
  const [showResult, setShowResult] = useState(() => canCompare(parseSlugs(params.slugs)));
  const [text, setText] = useState("");
  const [debounced, setDebounced] = useState("");
  const searchBox = useRef<React.ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(text), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const ipoQueries = useQueries({ queries: slugs.map((slug) => ({ queryKey: qk.ipo(slug), queryFn: () => fetchIpo(slug), staleTime: 60 * 1000 })) });
  const ipos = ipoQueries.map((q) => q.data as Ipo | undefined);
  const finQueries = useQueries({
    queries: ipos.map((ipo, i) => ({ queryKey: qk.financials(ipo?.id ?? `pending-${slugs[i]}`), queryFn: () => fetchFinancials((ipo as Ipo).id), enabled: Boolean(ipo), staleTime: 60 * 60 * 1000 })),
  });
  const ready = canCompare(slugs) && ipos.every(Boolean);
  const items: CompareItem[] = useMemo(() => (ready ? ipos.map((ipo, i) => ({ ipo: ipo as Ipo, financials: finQueries[i]?.data })) : []), [ready, ipos, finQueries]);
  const comparison = useMemo(() => (items.length ? buildComparison(items, t) : null), [items, t]);
  const failed = ipoQueries.some((q) => q.isError);

  // Suggestions, so nobody has to type: what is open, what is coming, what closed or listed most recently.
  const open = useIpos("open");
  const upcoming = useIpos("upcoming");
  const closed = useIpos("closed");
  const listed = useIpos("listed");
  const search = useIpoSearch(debounced);
  const searching = debounced.trim().length >= 2;
  const canAdd = slugs.length < MAX_COMPARE;
  const suggestions = useMemo(() => {
    const seen = new Set<string>();
    const out: IpoListItem[] = [];
    for (const i of [...(open.data ?? []), ...(upcoming.data ?? []), ...(closed.data ?? []), ...(listed.data ?? []).slice(0, 12)]) {
      if (seen.has(i.slug) || slugs.includes(i.slug)) continue;
      seen.add(i.slug);
      out.push(i);
      if (out.length === 10) break;
    }
    return out;
  }, [open.data, upcoming.data, closed.data, listed.data, slugs]);
  const results = searching ? (search.data ?? []).filter((r) => !slugs.includes(r.slug)).slice(0, 8) : suggestions;

  const add = (slug: string) => {
    setSlugs((cur) => addSlug(cur, slug));
    setText("");
    setDebounced("");
  };
  const compare = () => {
    if (!canCompare(slugs)) return;
    track("compare", { count: slugs.length, slugs: slugs.join(",") });
    setShowResult(true);
  };

  // ------------------------------------------------------------------ the result
  if (showResult && canCompare(slugs)) {
    const col = columnWidth(Math.min(width, 720), slugs.length, spacing.lg);
    return (
      <Screen>
        <PageHeader title={t("ipoList.compare.resultTitle")} subtitle={t("ipoList.compare.resultSub", { n: slugs.length })} onBack={() => setShowResult(false)} />
        {failed ? (
          <EmptyState icon="cloud-offline-outline" title={t("ipoList.compare.loadFailTitle")} message={t("ipoList.compare.loadFailMsg")} actionLabel={t("ipoList.compare.change")} onAction={() => setShowResult(false)} />
        ) : !comparison ? (
          <View style={{ padding: spacing.lg, gap: 14 }}>
            <Skeleton height={56} />
            <Skeleton height={20} />
            <Skeleton height={20} />
            <Skeleton height={20} width="80%" />
          </View>
        ) : (
          <ScrollView stickyHeaderIndices={[0]} contentContainerStyle={styles.column} showsVerticalScrollIndicator={false}>
            {/* The IPOs, kept in view while scrolling. Each one opens its own page. */}
            <View style={[styles.heads, { paddingHorizontal: spacing.lg, backgroundColor: colors.background, borderBottomColor: colors.border }]}>
              {items.map(({ ipo }) => (
                <PressableScale key={ipo.id} onPress={() => router.push({ pathname: "/ipo/[slug]", params: { slug: ipo.slug } })} accessibilityRole="button" accessibilityLabel={t("ipoList.compare.open", { name: ipo.name })} style={[styles.head, { width: col }]}>
                  <CompanyLogo uri={ipo.logo_url} name={ipo.name} size={36} />
                  <Text variant="label" numberOfLines={2} align="center" style={{ marginTop: 6 }}>
                    {ipo.display_name ?? ipo.name}
                  </Text>
                </PressableScale>
              ))}
            </View>

            {comparison.sections.map((section) => (
              <View key={section.id} style={{ marginTop: spacing.lg }}>
                <Text variant="h3" style={{ paddingHorizontal: spacing.lg, paddingBottom: 6 }}>
                  {section.title}
                </Text>
                <View style={[styles.card, { marginHorizontal: spacing.lg - 4, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface }]}>
                  {section.rows.map((row, r) => (
                    <View key={row.label} style={[styles.row, r > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]} accessible accessibilityLabel={`${row.label}: ${row.values.map((v, i) => `${items[i].ipo.display_name ?? items[i].ipo.name} ${v === "—" ? t("ipoList.compare.notAvailable") : v}`).join(", ")}`}>
                      <View style={styles.rowLabel}>
                        <Text variant="bodySm" color="textMuted">
                          {row.label}
                        </Text>
                        {row.note ? (
                          <Text variant="caption" color="textFaint" numberOfLines={1} style={{ flexShrink: 1 }}>
                            {row.note}
                          </Text>
                        ) : null}
                      </View>
                      <View style={styles.values}>
                        {row.values.map((v, i) => (
                          <View key={i} style={{ width: col - 2, alignItems: "center", paddingHorizontal: 4 }}>
                            <Text variant="title" numeric align="center" color={v === "—" ? "textFaint" : "text"} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>
                              {v}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            ))}

            <Text variant="caption" color="textFaint" style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, lineHeight: 17 }}>
              {comparison.unitsDiffer ? `${t("ipoList.compare.unitsNote")} ` : ""}
              {t("ipoList.compare.footnote")}
            </Text>
            <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
              <Button title={t("ipoList.compare.change")} variant="secondary" icon="swap-horizontal-outline" fullWidth onPress={() => setShowResult(false)} />
            </View>
            <Disclaimer compact />
          </ScrollView>
        )}
      </Screen>
    );
  }

  // ------------------------------------------------------------------ choosing
  return (
    <Screen>
      <PageHeader title={t("ipoList.compare.title")} subtitle={t("ipoList.compare.subtitle")} />
      <ScrollView contentContainerStyle={[styles.column, { paddingBottom: 24 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* The three places: filled ones can be emptied, empty ones take the next IPO you tap below */}
        <View style={{ paddingHorizontal: spacing.lg, gap: 8 }}>
          {Array.from({ length: MAX_COMPARE }, (_, i) => {
            const slug = slugs[i];
            const ipo = ipos[i];
            const next = !slug && i === slugs.length;
            return slug ? (
              <View key={slug} style={[styles.slot, { borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface }]}>
                <View style={[styles.num, { backgroundColor: colors.brand }]}>
                  <Text variant="caption" color={colors.textOnBrand} weight="bold" numeric>
                    {i + 1}
                  </Text>
                </View>
                {ipo ? <CompanyLogo uri={ipo.logo_url} name={ipo.name} size={36} /> : <Skeleton width={36} height={36} radius={8} />}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text variant="title" numberOfLines={1}>
                    {ipo ? (ipo.display_name ?? ipo.name) : ipoQueries[i]?.isError ? t("ipoList.compare.couldNotLoad") : t("ipoList.compare.loading")}
                  </Text>
                  {ipo ? (
                    <Text variant="caption" color="textMuted" numberOfLines={1}>
                      {boardLabel(ipo.board, ipo.sub_type, t)} · {t(`status.${ipo.status}`)}
                    </Text>
                  ) : null}
                </View>
                <PressableScale onPress={() => setSlugs(removeSlug(slugs, slug))} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("ipoList.compare.remove", { name: ipo?.name ?? slug })} style={styles.remove}>
                  <Ionicons name="close" size={18} color={colors.textMuted} />
                </PressableScale>
              </View>
            ) : (
              <PressableScale
                key={`empty-${i}`}
                onPress={() => searchBox.current?.focus()}
                accessibilityRole="button"
                accessibilityLabel={t("ipoList.compare.slotAdd", { slot: slotHint(i, t) })}
                style={[styles.slot, styles.empty, { borderColor: next ? colors.brand : colors.borderStrong, borderRadius: radius.md }]}
              >
                <View style={[styles.num, { backgroundColor: colors.surfaceAlt }]}>
                  <Text variant="caption" color="textMuted" weight="bold" numeric>
                    {i + 1}
                  </Text>
                </View>
                <Text variant="body" color={next ? "brand" : "textFaint"} style={{ flex: 1 }}>
                  {next ? t("ipoList.compare.addIpo") : slotHint(i, t)}
                </Text>
                {i >= 2 ? (
                  <Text variant="caption" color="textFaint">
                    {t("ipoList.compare.optional")}
                  </Text>
                ) : null}
                <Ionicons name="add" size={20} color={next ? colors.brand : colors.textFaint} />
              </PressableScale>
            );
          })}
        </View>

        {/* Find an IPO: type a name, or tap a suggestion */}
        {canAdd ? (
          <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
            <View style={[styles.input, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, borderRadius: radius.pill }]}>
              <Ionicons name="search-outline" size={18} color={colors.textFaint} />
              <TextInput
                ref={searchBox}
                value={text}
                onChangeText={setText}
                placeholder={t("ipoList.compare.searchPlaceholder")}
                placeholderTextColor={colors.textFaint}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
                style={[typography.body, { color: colors.text, flex: 1, paddingVertical: 0 }]}
                accessibilityLabel={t("ipoList.compare.searchLabel")}
              />
              {text ? (
                <PressableScale onPress={() => setText("")} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("ipoList.compare.clearSearch")}>
                  <Ionicons name="close-circle" size={18} color={colors.textFaint} />
                </PressableScale>
              ) : null}
            </View>
            <Text variant="overline" color="textMuted" style={{ marginTop: spacing.lg, marginBottom: 4 }}>
              {searching ? t("ipoList.compare.results") : t("ipoList.compare.suggestions")}
            </Text>
            {searching && search.isLoading ? (
              <View style={{ paddingVertical: 10, gap: 10 }}>
                <Skeleton />
                <Skeleton width="70%" />
              </View>
            ) : results.length === 0 ? (
              <Text variant="bodySm" color="textMuted" style={{ paddingVertical: 10 }}>
                {searching ? t("ipoList.compare.noResults") : t("ipoList.compare.typeHint")}
              </Text>
            ) : (
              results.map((r) => (
                <PressableScale key={r.id} onPress={() => add(r.slug)} accessibilityRole="button" accessibilityLabel={t("ipoList.compare.addName", { name: r.name })} style={[styles.result, { borderBottomColor: colors.border }]}>
                  <CompanyLogo uri={r.logo_url} name={r.name} size={36} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text variant="title" numberOfLines={1}>
                      {r.display_name ?? r.name}
                    </Text>
                    <Text variant="caption" color="textMuted" numberOfLines={1}>
                      {boardLabel(r.board, r.sub_type, t)} · {t(`status.${r.status}`)}
                    </Text>
                  </View>
                  <View style={[styles.addBtn, { borderColor: colors.brand }]}>
                    <Ionicons name="add" size={16} color={colors.brand} />
                    <Text variant="caption" color="brand" weight="bold">
                      {t("ipoList.compare.add")}
                    </Text>
                  </View>
                </PressableScale>
              ))
            )}
          </View>
        ) : (
          <Text variant="bodySm" color="textMuted" style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
            {t("ipoList.compare.full")}
          </Text>
        )}
      </ScrollView>

      {/* The one action of this screen, always in reach */}
      <View style={[styles.footer, { paddingHorizontal: spacing.lg, borderTopColor: colors.border, backgroundColor: colors.background }]}>
        <Button title={compareButtonLabel(slugs.length, t)} variant="dark" size="lg" icon="git-compare-outline" fullWidth disabled={!canCompare(slugs)} onPress={compare} />
        <Text variant="caption" color="textFaint" align="center" style={{ marginTop: 6 }}>
          {t("ipoList.compare.footer")}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: { paddingBottom: 40, width: "100%", maxWidth: 720, alignSelf: "center" },
  slot: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, minHeight: 60, borderWidth: 1 },
  empty: { borderStyle: "dashed" },
  num: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  remove: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  input: { flexDirection: "row", alignItems: "center", gap: 8, height: 46, paddingHorizontal: 14, borderWidth: StyleSheet.hairlineWidth },
  result: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  addBtn: { flexDirection: "row", alignItems: "center", gap: 2, height: 30, paddingHorizontal: 10, borderRadius: 15, borderWidth: 1 },
  footer: { paddingTop: 10, paddingBottom: 10, borderTopWidth: StyleSheet.hairlineWidth },
  heads: { flexDirection: "row", paddingTop: 6, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  head: { alignItems: "center", paddingHorizontal: 4 },
  card: { borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  row: { paddingVertical: 10 },
  rowLabel: { flexDirection: "row", alignItems: "baseline", gap: 8, paddingHorizontal: 12, marginBottom: 4 },
  values: { flexDirection: "row", paddingHorizontal: 4 },
});
