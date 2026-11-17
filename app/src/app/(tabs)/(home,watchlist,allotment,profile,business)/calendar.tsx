// IPO calendar, kept simple: a month, a dot on the days when something happens, and a plain list of
// "what happens when" underneath. Tap a day to see just that day.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";

import { EmptyState, ErrorState, PressableScale, Screen, Text } from "@/components/ui";
import { todayIst } from "@/features/applications/family";
import { useCalendarIpos } from "@/features/calendar/api";
import { agenda, daySpoken, eventsByDate, friendlyDay, gridRange, kindInfo, monthTitle, monthWeeks, shiftMonth, WEEKDAYS, type CalendarEvent } from "@/features/calendar/calendar";
import { CompanyLogo } from "@/features/ipos/components/IpoBits";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function IpoCalendarScreen() {
  const { colors, spacing, mode } = useTheme();
  const { width } = useWindowDimensions();
  const today = todayIst();
  const thisYear = Number(today.slice(0, 4));
  const thisMonth0 = Number(today.slice(5, 7)) - 1;
  const [month, setMonth] = useState({ year: thisYear, month0: thisMonth0 });
  // The day the person tapped; null = none, the list shows what is coming.
  const [selected, setSelected] = useState<string | null>(null);

  const weeks = useMemo(() => monthWeeks(month.year, month.month0), [month]);
  const range = useMemo(() => gridRange(month.year, month.month0), [month]);
  const ipos = useCalendarIpos(range.start, range.end);
  const byDate = useMemo(() => eventsByDate(ipos.data ?? []), [ipos.data]);
  const days = useMemo(() => agenda(byDate, month.year, month.month0), [byDate, month]);
  const isThisMonth = month.year === thisYear && month.month0 === thisMonth0;
  // What the list shows: the tapped day, or (this month) today onwards, or (another month) the whole month.
  const listed = selected ? [{ date: selected, events: byDate.get(selected) ?? [] }] : isThisMonth ? days.filter((d) => d.date >= today) : days;
  const color = (kind: CalendarEvent["kind"]) => (mode === "dark" ? kindInfo(kind).colorDark : kindInfo(kind).color);

  const go = (by: number) => {
    setMonth(shiftMonth(month.year, month.month0, by));
    setSelected(null);
  };
  const cell = Math.floor((Math.min(width, 560) - spacing.lg * 2) / 7);

  return (
    <Screen>
      <PageHeader title="IPO calendar" />
      <ScrollView contentContainerStyle={styles.column} refreshControl={<RefreshControl refreshing={ipos.isRefetching} onRefresh={() => void ipos.refetch()} tintColor={colors.textMuted} />}>
        {/* Month and arrows */}
        <View style={[styles.monthBar, { paddingHorizontal: spacing.lg }]}>
          <PressableScale onPress={() => go(-1)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Previous month" style={styles.arrow}>
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </PressableScale>
          <Text variant="h2" accessibilityRole="header" style={{ flex: 1, textAlign: "center" }}>
            {monthTitle(month.year, month.month0)}
          </Text>
          <PressableScale onPress={() => go(1)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Next month" style={styles.arrow}>
            <Ionicons name="chevron-forward" size={22} color={colors.text} />
          </PressableScale>
        </View>

        {/* The month: a number per day, and one dot where something happens */}
        <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.sm, alignItems: "center" }}>
          <View style={styles.week}>
            {WEEKDAYS.map((d) => (
              <View key={d} style={{ width: cell, alignItems: "center", paddingBottom: 4 }}>
                <Text variant="caption" color="textFaint">
                  {d}
                </Text>
              </View>
            ))}
          </View>
          {weeks.map((week) => (
            <View key={week[0].date} style={styles.week}>
              {week.map((c) => {
                const events = c.inMonth ? byDate.get(c.date) : undefined;
                const has = Boolean(events?.length);
                const isToday = c.date === today;
                const isSelected = c.date === selected;
                return (
                  <PressableScale
                    key={c.date}
                    onPress={() => setSelected(isSelected ? null : c.date)}
                    disabled={!c.inMonth}
                    scaleTo={0.92}
                    accessibilityRole="button"
                    accessibilityLabel={`${daySpoken(c.date, events)}${isToday ? ", today" : ""}`}
                    accessibilityState={{ selected: isSelected }}
                    style={{ width: cell, height: 46, alignItems: "center", justifyContent: "center" }}
                  >
                    <View style={[styles.day, { backgroundColor: isSelected ? colors.brand : "transparent", borderColor: isToday && !isSelected ? colors.brand : "transparent" }]}>
                      <Text variant="label" color={isSelected ? colors.textOnBrand : !c.inMonth ? "textFaint" : isToday ? "brand" : "text"} numeric style={{ opacity: c.inMonth ? 1 : 0.45 }}>
                        {c.day}
                      </Text>
                    </View>
                    <View style={[styles.dot, { backgroundColor: has ? (isSelected ? colors.brand : colors.primary) : "transparent" }]} />
                  </PressableScale>
                );
              })}
            </View>
          ))}
        </View>

        {/* What happens when */}
        <View style={[styles.listHead, { paddingHorizontal: spacing.lg, marginTop: spacing.md }]}>
          <Text variant="h3" style={{ flex: 1 }}>
            {selected ? friendlyDay(selected, today) : isThisMonth ? "Coming up" : "This month"}
          </Text>
          {selected || !isThisMonth ? (
            <PressableScale
              onPress={() => {
                setMonth({ year: thisYear, month0: thisMonth0 });
                setSelected(null);
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Show what is coming up"
            >
              <Text variant="label" color="brand">
                {isThisMonth ? "Show all" : "Back to today"}
              </Text>
            </PressableScale>
          ) : null}
        </View>

        {ipos.isLoading ? (
          <Text variant="bodySm" color="textMuted" style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}>
            Loading dates…
          </Text>
        ) : ipos.isError ? (
          <ErrorState onRetry={() => void ipos.refetch()} />
        ) : listed.every((d) => d.events.length === 0) ? (
          <EmptyState compact icon="calendar-outline" title={selected ? "Nothing on this day" : isThisMonth ? "Nothing more this month" : "Nothing this month"} message={selected ? "Tap a day with a dot to see what happens." : "New IPO dates appear here as soon as they are announced."} />
        ) : (
          listed.map((d) => (
            <View key={d.date}>
              {selected ? null : (
                <Text variant="overline" color={d.date === today ? "brand" : "textMuted"} style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: 4 }}>
                  {friendlyDay(d.date, today)}
                </Text>
              )}
              {d.events.map((e) => (
                <EventRow key={`${e.kind}-${e.ipo.id}`} event={e} color={color(e.kind)} />
              ))}
            </View>
          ))
        )}

        <Text variant="caption" color="textFaint" style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xl, lineHeight: 17 }}>
          Dates can change. Allotment and listing dates are tentative until confirmed.
        </Text>
      </ScrollView>
    </Screen>
  );
}

/** One line: which IPO, and what happens to it. */
function EventRow({ event, color }: { event: CalendarEvent; color: string }) {
  const { colors, spacing } = useTheme();
  const info = kindInfo(event.kind);
  const name = event.ipo.display_name ?? event.ipo.name;
  return (
    <PressableScale
      onPress={() => router.push({ pathname: "/ipo/[slug]", params: { slug: event.ipo.slug } })}
      accessibilityRole="button"
      accessibilityLabel={`${name}: ${info.hint}`}
      style={[styles.event, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]}
    >
      <CompanyLogo uri={event.ipo.logo_url} name={event.ipo.name} size={40} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="title" numberOfLines={1}>
          {name}
        </Text>
        <View style={styles.what}>
          <View style={[styles.whatDot, { backgroundColor: color }]} />
          <Text variant="bodySm" color={color} numberOfLines={1} style={{ flexShrink: 1 }}>
            {info.hint}
          </Text>
        </View>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  column: { paddingBottom: 40, width: "100%", maxWidth: 560, alignSelf: "center" },
  monthBar: { flexDirection: "row", alignItems: "center", gap: 8 },
  arrow: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  week: { flexDirection: "row" },
  day: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  dot: { width: 5, height: 5, borderRadius: 2.5, marginTop: 2 },
  listHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  event: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  what: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  whatDot: { width: 7, height: 7, borderRadius: 3.5 },
});
