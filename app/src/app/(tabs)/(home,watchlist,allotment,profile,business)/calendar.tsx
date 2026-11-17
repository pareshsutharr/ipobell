// IPO calendar: a whole month at a glance, with what happens to which IPO on each date.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";

import { EmptyState, ErrorState, PressableScale, Screen, Text } from "@/components/ui";
import { todayIst } from "@/features/applications/family";
import { useCalendarIpos } from "@/features/calendar/api";
import { agenda, daySpoken, dayTitle, eventsByDate, gridRange, kindInfo, KINDS, kindsOn, monthTitle, monthWeeks, shiftMonth, WEEKDAYS, type CalendarEvent } from "@/features/calendar/calendar";
import { boardLabel, CompanyLogo } from "@/features/ipos/components/IpoBits";
import type { Board } from "@/features/ipos/types";
import { PageHeader } from "@/features/shell/components/PageHeader";
import { useTheme } from "@/lib/theme/ThemeProvider";

export default function IpoCalendarScreen() {
  const { colors, spacing, radius, mode } = useTheme();
  const { width } = useWindowDimensions();
  const today = todayIst();
  const [month, setMonth] = useState({ year: Number(today.slice(0, 4)), month0: Number(today.slice(5, 7)) - 1 });
  // The day the person tapped. undefined = not tapped yet: today is shown if something happens today, otherwise the whole month.
  const [picked, setSelected] = useState<string | null | undefined>(undefined);

  const weeks = useMemo(() => monthWeeks(month.year, month.month0), [month]);
  const range = useMemo(() => gridRange(month.year, month.month0), [month]);
  const ipos = useCalendarIpos(range.start, range.end);
  const byDate = useMemo(() => eventsByDate(ipos.data ?? []), [ipos.data]);
  const days = useMemo(() => agenda(byDate, month.year, month.month0), [byDate, month]);
  const color = (kind: CalendarEvent["kind"]) => (mode === "dark" ? kindInfo(kind).colorDark : kindInfo(kind).color);

  const go = (by: number) => {
    const next = shiftMonth(month.year, month.month0, by);
    setMonth(next);
    // back in the month that holds today, today is chosen again if it has events; elsewhere the whole month is listed
    setSelected(next.year === Number(today.slice(0, 4)) && next.month0 === Number(today.slice(5, 7)) - 1 ? undefined : null);
  };
  const isThisMonth = month.year === Number(today.slice(0, 4)) && month.month0 === Number(today.slice(5, 7)) - 1;
  const selected = picked === undefined ? (isThisMonth && (byDate.get(today)?.length ?? 0) > 0 ? today : null) : picked;
  // in the current month, what is still to come is listed first
  const coming = isThisMonth ? days.filter((d) => d.date >= today) : days;
  const earlier = isThisMonth ? days.filter((d) => d.date < today) : [];
  const grid = Math.min(width, 720) - spacing.lg * 2;
  const cell = Math.floor(grid / 7);
  const selectedEvents = selected ? byDate.get(selected) ?? [] : [];

  return (
    <Screen>
      <PageHeader title="IPO calendar" subtitle="What happens on which date" />
      <ScrollView contentContainerStyle={styles.column} refreshControl={<RefreshControl refreshing={ipos.isRefetching} onRefresh={() => void ipos.refetch()} tintColor={colors.textMuted} />}>
        {/* Month and arrows */}
        <View style={[styles.monthBar, { paddingHorizontal: spacing.lg }]}>
          <PressableScale onPress={() => go(-1)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Previous month" style={[styles.arrow, { borderColor: colors.border }]}>
            <Ionicons name="chevron-back" size={20} color={colors.text} />
          </PressableScale>
          <View style={{ flex: 1, alignItems: "center" }}>
            <Text variant="h2" accessibilityRole="header">
              {monthTitle(month.year, month.month0)}
            </Text>
            {!isThisMonth ? (
              <PressableScale
                onPress={() => {
                  setMonth({ year: Number(today.slice(0, 4)), month0: Number(today.slice(5, 7)) - 1 });
                  setSelected(undefined);
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Go to today"
              >
                <Text variant="caption" color="brand">
                  Back to today
                </Text>
              </PressableScale>
            ) : null}
          </View>
          <PressableScale onPress={() => go(1)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Next month" style={[styles.arrow, { borderColor: colors.border }]}>
            <Ionicons name="chevron-forward" size={20} color={colors.text} />
          </PressableScale>
        </View>

        {/* The month */}
        <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.md }}>
          <View style={styles.week}>
            {WEEKDAYS.map((d) => (
              <View key={d} style={{ width: cell, alignItems: "center", paddingBottom: 6 }}>
                <Text variant="caption" color="textFaint">
                  {d}
                </Text>
              </View>
            ))}
          </View>
          {weeks.map((week) => (
            <View key={week[0].date} style={styles.week}>
              {week.map((c) => {
                const events = byDate.get(c.date);
                const kinds = kindsOn(events);
                const isToday = c.date === today;
                const isSelected = c.date === selected;
                return (
                  <PressableScale
                    key={c.date}
                    onPress={() => setSelected(isSelected ? null : c.date)}
                    disabled={!c.inMonth}
                    scaleTo={0.94}
                    accessibilityRole="button"
                    accessibilityLabel={daySpoken(c.date, events)}
                    accessibilityState={{ selected: isSelected }}
                    style={[styles.cell, { width: cell, height: Math.max(52, Math.min(64, cell + 6)), borderRadius: radius.sm, backgroundColor: isSelected ? colors.brand : "transparent", borderColor: isToday && !isSelected ? colors.brand : "transparent", opacity: c.inMonth ? 1 : 0.3 }]}
                  >
                    <Text variant="label" color={isSelected ? colors.textOnBrand : isToday ? "brand" : "text"} numeric>
                      {c.day}
                    </Text>
                    <View style={styles.dots}>
                      {c.inMonth
                        ? kinds.map((k) => <View key={k} style={[styles.dot, { backgroundColor: isSelected ? colors.textOnBrand : color(k) }]} />)
                        : null}
                    </View>
                    {c.inMonth && events && events.length > 1 ? (
                      <Text color={isSelected ? colors.textOnBrand : "textFaint"} numeric style={styles.count}>
                        {events.length}
                      </Text>
                    ) : null}
                  </PressableScale>
                );
              })}
            </View>
          ))}

          {/* What the dots mean */}
          <View style={[styles.legend, { marginTop: spacing.md }]}>
            {KINDS.map((k) => (
              <View key={k.kind} style={styles.legendItem}>
                <View style={[styles.dot, { backgroundColor: color(k.kind) }]} />
                <Text variant="caption" color="textMuted">
                  {k.label}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* What happens */}
        <View style={{ marginTop: spacing.lg }}>
          {ipos.isLoading ? (
            <Text variant="bodySm" color="textMuted" style={{ paddingHorizontal: spacing.lg }}>
              Loading dates…
            </Text>
          ) : ipos.isError ? (
            <ErrorState onRetry={() => void ipos.refetch()} />
          ) : selected ? (
            <>
              <DayHeading date={selected} today={today} count={selectedEvents.length} onShowAll={() => setSelected(null)} />
              {selectedEvents.length === 0 ? (
                <Text variant="bodySm" color="textMuted" style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
                  No IPO event on this day.
                </Text>
              ) : (
                selectedEvents.map((e) => <EventRow key={`${e.kind}-${e.ipo.id}`} event={e} color={color(e.kind)} />)
              )}
            </>
          ) : days.length === 0 ? (
            <EmptyState icon="calendar-outline" title="Nothing this month" message="No IPO opens, closes, allots or lists in this month, as far as dates are announced." />
          ) : (
            <>
              {isThisMonth && coming.length === 0 ? (
                <Text variant="bodySm" color="textMuted" style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
                  Nothing more is scheduled this month.
                </Text>
              ) : null}
              {coming.map((d) => (
                <View key={d.date}>
                  <DayHeading date={d.date} today={today} count={d.events.length} />
                  {d.events.map((e) => (
                    <EventRow key={`${e.kind}-${e.ipo.id}`} event={e} color={color(e.kind)} />
                  ))}
                </View>
              ))}
              {earlier.length ? (
                <Text variant="overline" color="textFaint" style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.sm }}>
                  Earlier this month
                </Text>
              ) : null}
              {earlier.map((d) => (
                <View key={d.date} style={{ opacity: 0.75 }}>
                  <DayHeading date={d.date} today={today} count={d.events.length} />
                  {d.events.map((e) => (
                    <EventRow key={`${e.kind}-${e.ipo.id}`} event={e} color={color(e.kind)} />
                  ))}
                </View>
              ))}
            </>
          )}
        </View>

        <Text variant="caption" color="textFaint" style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.xl, lineHeight: 17 }}>
          Dates come from the offer documents and exchange notices and can change. Allotment, refund and listing dates are tentative until the registrar and the exchange confirm them.
        </Text>
      </ScrollView>
    </Screen>
  );
}

function DayHeading({ date, today, count, onShowAll }: { date: string; today: string; count: number; onShowAll?: () => void }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={[styles.dayHead, { paddingHorizontal: spacing.lg, backgroundColor: colors.surfaceAlt }]}>
      <Text variant="label" style={{ flex: 1 }}>
        {dayTitle(date)}
        {date === today ? " · Today" : ""}
      </Text>
      <Text variant="caption" color="textMuted" numeric>
        {count === 0 ? "" : count === 1 ? "1 event" : `${count} events`}
      </Text>
      {onShowAll ? (
        <PressableScale onPress={onShowAll} hitSlop={8} accessibilityRole="button" accessibilityLabel="Show the whole month">
          <Text variant="caption" color="brand">
            Whole month
          </Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

function EventRow({ event, color }: { event: CalendarEvent; color: string }) {
  const { colors, spacing } = useTheme();
  const info = kindInfo(event.kind);
  const name = event.ipo.display_name ?? event.ipo.name;
  return (
    <PressableScale
      onPress={() => router.push({ pathname: "/ipo/[slug]", params: { slug: event.ipo.slug } })}
      accessibilityRole="button"
      accessibilityLabel={`${name}: ${info.label}. ${info.hint}`}
      style={[styles.event, { paddingHorizontal: spacing.lg, borderBottomColor: colors.border }]}
    >
      <View style={[styles.bar, { backgroundColor: color }]} />
      <CompanyLogo uri={event.ipo.logo_url} name={event.ipo.name} size={36} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="title" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {event.ipo.board ? `${boardLabel(event.ipo.board as Board, event.ipo.sub_type ?? null)} · ` : ""}
          {info.hint}
        </Text>
      </View>
      <View style={[styles.tag, { borderColor: color }]}>
        <Text variant="caption" color={color} weight="bold" numberOfLines={1}>
          {info.label}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  column: { paddingBottom: 40, width: "100%", maxWidth: 720, alignSelf: "center" },
  monthBar: { flexDirection: "row", alignItems: "center", gap: 12 },
  arrow: { width: 40, height: 40, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, alignItems: "center", justifyContent: "center" },
  week: { flexDirection: "row" },
  cell: { alignItems: "center", justifyContent: "flex-start", paddingTop: 6, borderWidth: 1.5 },
  dots: { flexDirection: "row", gap: 2, marginTop: 4, height: 5 },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  count: { fontSize: 9, lineHeight: 11, marginTop: 2 },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 6 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  dayHead: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  event: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  bar: { width: 4, height: 36, borderRadius: 2 },
  tag: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, height: 24, alignItems: "center", justifyContent: "center", maxWidth: 110 },
});
