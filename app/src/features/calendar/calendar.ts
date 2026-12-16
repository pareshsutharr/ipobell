// The IPO calendar: a month laid out in weeks, and what happens to which IPO on each date. Pure.
// Words come from `t` (the person's language); without one they are in English.
import { english, MONTH_SHORT_KEYS, WEEKDAY_KEYS } from "@/features/ipos/countdownText";
import type { Translate, TranslationKey } from "@/lib/i18n";

export type EventKind = "opens" | "closes" | "allotment" | "listing";

export interface KindInfo {
  kind: EventKind;
  label: string;
  /** Which date of an IPO this is. */
  field: "open_date" | "close_date" | "allotment_date" | "listing_date";
  /** What happens, as a short plain sentence. */
  hint: string;
  color: string;
  /** The same colour, readable on a dark screen. */
  colorDark: string;
}

/**
 * The four dates an investor acts on, in the order they happen. Refund and demat-credit dates are left out on
 * purpose: they fall between allotment and listing, need no action, and only crowd the calendar.
 */
export const KINDS: KindInfo[] = [
  { kind: "opens", label: "Opens", field: "open_date", hint: "Opens for applying", color: "#15803D", colorDark: "#4ADE80" },
  { kind: "closes", label: "Closes", field: "close_date", hint: "Last day to apply", color: "#C2410C", colorDark: "#FDBA74" },
  { kind: "allotment", label: "Allotment", field: "allotment_date", hint: "Allotment result", color: "#0F2D52", colorDark: "#93C5FD" },
  { kind: "listing", label: "Listing", field: "listing_date", hint: "Lists on the exchange", color: "#A47A1E", colorDark: "#F2D27A" },
];

export const DATE_FIELDS = KINDS.map((k) => k.field);
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const MONTH_KEYS: TranslationKey[] = ["ipoList.cal.month.jan", "ipoList.cal.month.feb", "ipoList.cal.month.mar", "ipoList.cal.month.apr", "ipoList.cal.month.may", "ipoList.cal.month.jun", "ipoList.cal.month.jul", "ipoList.cal.month.aug", "ipoList.cal.month.sep", "ipoList.cal.month.oct", "ipoList.cal.month.nov", "ipoList.cal.month.dec"];
const KIND_LABEL_KEYS: Record<EventKind, TranslationKey> = { opens: "ipoList.cal.kind.opens", closes: "ipoList.cal.kind.closes", allotment: "ipoList.cal.kind.allotment", listing: "ipoList.cal.kind.listing" };
const KIND_HINT_KEYS: Record<EventKind, TranslationKey> = { opens: "ipoList.cal.hint.opens", closes: "ipoList.cal.hint.closes", allotment: "ipoList.cal.hint.allotment", listing: "ipoList.cal.hint.listing" };

/** "Mon" … in the person's language; index 0 is Sunday, as in WEEKDAYS. */
export function weekdayShort(index: number, t: Translate = english): string {
  return t(WEEKDAY_KEYS[index]);
}

/** "Opens", "Closes", "Allotment", "Listing" in the person's language. */
export function kindLabel(kind: EventKind, t: Translate = english): string {
  return t(KIND_LABEL_KEYS[kind]);
}

/** What happens on that date, as a short plain sentence, in the person's language. */
export function kindHint(kind: EventKind, t: Translate = english): string {
  return t(KIND_HINT_KEYS[kind]);
}

export interface CalendarIpo {
  id: string;
  slug: string;
  name: string;
  display_name?: string | null;
  board?: string | null;
  sub_type?: string | null;
  logo_url?: string | null;
  open_date?: string | null;
  close_date?: string | null;
  allotment_date?: string | null;
  listing_date?: string | null;
}

export interface CalendarEvent {
  date: string;
  kind: EventKind;
  ipo: CalendarIpo;
}

const ISO = /^\d{4}-\d{2}-\d{2}/;
const pad = (n: number) => String(n).padStart(2, "0");
export const iso = (y: number, m0: number, d: number) => `${y}-${pad(m0 + 1)}-${pad(d)}`;

/** "November 2026" */
export function monthTitle(year: number, month0: number, t: Translate = english): string {
  return `${t(MONTH_KEYS[month0])} ${year}`;
}

/** The month before or after, across year ends. */
export function shiftMonth(year: number, month0: number, by: number): { year: number; month0: number } {
  const n = year * 12 + month0 + by;
  return { year: Math.floor(n / 12), month0: ((n % 12) + 12) % 12 };
}

export interface DayCell {
  date: string;
  day: number;
  /** false for the grey days of the month before or after that fill the first and last week. */
  inMonth: boolean;
}

/** The weeks of a month, Sunday first. Every week has seven days; the first and last are filled from the neighbouring months. */
export function monthWeeks(year: number, month0: number): DayCell[][] {
  const first = new Date(Date.UTC(year, month0, 1));
  const start = new Date(first);
  start.setUTCDate(1 - first.getUTCDay());
  const weeks: DayCell[][] = [];
  const cur = new Date(start);
  for (let w = 0; w < 6; w++) {
    const week: DayCell[] = [];
    for (let d = 0; d < 7; d++) {
      week.push({ date: iso(cur.getUTCFullYear(), cur.getUTCMonth(), cur.getUTCDate()), day: cur.getUTCDate(), inMonth: cur.getUTCMonth() === month0 });
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
    if (w > 3 && !week.some((c) => c.inMonth)) break; // a sixth week only when the month needs it
    weeks.push(week);
  }
  return weeks;
}

/** The first and last date shown for a month (including the grey days), for asking the server. */
export function gridRange(year: number, month0: number): { start: string; end: string } {
  const weeks = monthWeeks(year, month0);
  return { start: weeks[0][0].date, end: weeks[weeks.length - 1][6].date };
}

/** Every dated step of these IPOs, by date, each day's events in the order of an IPO's life and then by name. */
export function eventsByDate(ipos: CalendarIpo[]): Map<string, CalendarEvent[]> {
  const out = new Map<string, CalendarEvent[]>();
  const seen = new Set<string>();
  for (const ipo of ipos) {
    if (!ipo || !ipo.id || seen.has(ipo.id)) continue;
    seen.add(ipo.id);
    for (const k of KINDS) {
      const raw = ipo[k.field];
      if (typeof raw !== "string" || !ISO.test(raw)) continue;
      const date = raw.slice(0, 10);
      const list = out.get(date) ?? [];
      list.push({ date, kind: k.kind, ipo });
      out.set(date, list);
    }
  }
  const order = new Map(KINDS.map((k, i) => [k.kind, i]));
  for (const list of out.values()) list.sort((a, b) => (order.get(a.kind) ?? 0) - (order.get(b.kind) ?? 0) || (a.ipo.display_name ?? a.ipo.name).localeCompare(b.ipo.display_name ?? b.ipo.name));
  return out;
}

/** The kinds that happen on a day, once each, for the dots under the day number. */
export function kindsOn(events: CalendarEvent[] | undefined): EventKind[] {
  const present = new Set((events ?? []).map((e) => e.kind));
  return KINDS.map((k) => k.kind).filter((k) => present.has(k));
}

/** The days of one month that have events, in date order. */
export function agenda(map: Map<string, CalendarEvent[]>, year: number, month0: number): { date: string; events: CalendarEvent[] }[] {
  const prefix = `${year}-${pad(month0 + 1)}-`;
  return [...map.entries()]
    .filter(([date]) => date.startsWith(prefix))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, events]) => ({ date, events }));
}

export function kindInfo(kind: EventKind): KindInfo {
  return KINDS.find((k) => k.kind === kind) as KindInfo;
}

/** "Today", "Tomorrow", or "Mon, 23 Nov". */
export function friendlyDay(date: string, today: string, t: Translate = english): string {
  if (date === today) return t("ipoList.cal.today");
  const next = new Date(`${today.slice(0, 10)}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  if (date === next.toISOString().slice(0, 10)) return t("ipoList.cal.tomorrow");
  return dayTitle(date, t);
}

/** "Mon, 23 Nov" */
export function dayTitle(date: string, t: Translate = english): string {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  return `${t(WEEKDAY_KEYS[d.getUTCDay()])}, ${d.getUTCDate()} ${t(MONTH_SHORT_KEYS[d.getUTCMonth()])}`;
}

/** "3 events" for a screen reader, with what kinds. */
export function daySpoken(date: string, events: CalendarEvent[] | undefined, t: Translate = english): string {
  const n = events?.length ?? 0;
  const day = dayTitle(date, t);
  if (!n) return t("ipoList.cal.spokenNothing", { day });
  const kinds = kindsOn(events)
    .map((k) => kindLabel(k, t).toLowerCase())
    .join(", ");
  return t(n === 1 ? "ipoList.cal.spokenOne" : "ipoList.cal.spokenMany", { day, n, kinds });
}

/** The server filter for IPOs with any dated step inside a range. */
export function rangeFilter(start: string, end: string): string {
  return DATE_FIELDS.map((f) => `and(${f}.gte.${start},${f}.lte.${end})`).join(",");
}
