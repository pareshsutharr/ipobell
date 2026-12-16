// The countdown strip on an IPO row: how long until bidding opens, bidding closes, or the shares list.
// The feed gives dates, not times, so the usual exchange timings are used (India time): bidding opens at 10:00 am,
// bidding closes at 5:00 pm, and shares start trading at 10:00 am. Pure; the row re-reads the clock every minute.
import type { IpoListItem } from "@/features/ipos/types";

export type CountdownKind = "opens" | "closes" | "allotment" | "lists";
/** Colour of the strip: green before opening, amber while closing, red in the last hours, blue for allotment and listing. */
export type CountdownCode = "opensIn" | "openingNow" | "closesIn" | "biddingClosed" | "allotmentToday" | "allotmentTomorrow" | "allotmentIn" | "listsIn" | "listingToday";
export type CountdownTone = "gain" | "warning" | "loss" | "info";

export interface Countdown {
  kind: CountdownKind;
  tone: CountdownTone;
  /** "Opens in 1 day 1 hr" */
  text: string;
  /** "Wed 18 Nov, 10:00 am" (or just the day for allotment, which has no fixed time). */
  when: string;
  /** The day `when` is about (yyyy-mm-dd) and the time of day, if any ("10:00"), so `when` can be written in another language. */
  whenDay: string;
  whenTime?: string;
  icon: "time-outline" | "hourglass-outline" | "ribbon-outline" | "trending-up-outline";
  /** Which sentence `text` is, so it can be written in another language. */
  code: CountdownCode;
  /** Time left in milliseconds, for the sentences that count down to a time of day. */
  leftMs?: number;
  /** Days left, for "Allotment in 3 days". */
  days?: number;
}

export const OPEN_TIME = "10:00";
export const CLOSE_TIME = "17:00";
export const LISTING_TIME = "10:00";
/** The strip appears when the event is at most this many days away. */
export const SHOW_WITHIN_DAYS = 7;
/** Under this many hours left to bid, the strip turns red. */
export const URGENT_HOURS = 6;

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d);

/** The instant of a time of day on a date, in India time. */
export function istInstant(day: string, time: string): number {
  return Date.parse(`${day.slice(0, 10)}T${time}:00+05:30`);
}

/** Today's date in India, yyyy-mm-dd. */
export function istDay(nowMs: number): string {
  return new Date(nowMs + 5.5 * HOUR).toISOString().slice(0, 10);
}

export type DurationPart = { unit: "underMinute" } | { unit: "day" | "days" | "hr" | "min"; n: number };

/** The same rounding as durationText, as parts that can be written in any language. */
export function durationParts(ms: number): DurationPart[] {
  if (ms < MIN) return [{ unit: "underMinute" }];
  const days = Math.floor(ms / DAY), hours = Math.floor((ms % DAY) / HOUR), mins = Math.floor((ms % HOUR) / MIN);
  const d: DurationPart = { unit: days === 1 ? "day" : "days", n: days };
  if (days >= 2) return hours >= 12 ? [{ unit: "days", n: days + 1 }] : [d];
  if (days === 1) return hours > 0 ? [d, { unit: "hr", n: hours }] : [d];
  if (hours > 0) return mins > 0 ? [{ unit: "hr", n: hours }, { unit: "min", n: mins }] : [{ unit: "hr", n: hours }];
  return [{ unit: "min", n: mins }];
}

/** "1 day 1 hr", "3 hr 20 min", "12 min", "under a minute". Hours are dropped after two days, minutes after a day. */
export function durationText(ms: number): string {
  if (ms < MIN) return "under a minute";
  const days = Math.floor(ms / DAY), hours = Math.floor((ms % DAY) / HOUR), mins = Math.floor((ms % HOUR) / MIN);
  const d = `${days} ${days === 1 ? "day" : "days"}`;
  if (days >= 2) return hours >= 12 ? `${days + 1} days` : d;
  if (days === 1) return hours > 0 ? `${d} ${hours} hr` : d;
  if (hours > 0) return mins > 0 ? `${hours} hr ${mins} min` : `${hours} hr`;
  return `${mins} min`;
}

function dayLabel(day: string): string {
  const d = new Date(`${day.slice(0, 10)}T00:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
export const clock = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

type Row = Pick<IpoListItem, "status" | "open_date" | "close_date" | "allotment_date" | "listing_date" | "dates_tba">;

/** What the strip says for this IPO right now, or null when there is nothing coming up soon. */
export function ipoCountdown(ipo: Row, nowMs: number): Countdown | null {
  const today = istDay(nowMs);
  const soon = (day: string) => daysBetween(today, day) <= SHOW_WITHIN_DAYS;

  if (ipo.status === "upcoming") {
    if (ipo.dates_tba || !isDay(ipo.open_date) || !soon(ipo.open_date)) return null;
    const left = istInstant(ipo.open_date, OPEN_TIME) - nowMs;
    const when = `${dayLabel(ipo.open_date)}, ${clock(OPEN_TIME)}`;
    const at = { when, whenDay: ipo.open_date.slice(0, 10), whenTime: OPEN_TIME };
    if (left <= 0) return daysBetween(today, ipo.open_date) === 0 ? { kind: "opens", tone: "gain", text: "Opening now", ...at, icon: "time-outline", code: "openingNow" } : null;
    return { kind: "opens", tone: "gain", text: `Opens in ${durationText(left)}`, ...at, icon: "time-outline", code: "opensIn", leftMs: left };
  }

  if (ipo.status === "open") {
    if (!isDay(ipo.close_date) || !soon(ipo.close_date)) return null;
    const left = istInstant(ipo.close_date, CLOSE_TIME) - nowMs;
    const when = `${dayLabel(ipo.close_date)}, ${clock(CLOSE_TIME)}`;
    const at = { when, whenDay: ipo.close_date.slice(0, 10), whenTime: CLOSE_TIME };
    if (left <= 0) return daysBetween(today, ipo.close_date) === 0 ? { kind: "closes", tone: "loss", text: "Bidding has closed", ...at, icon: "hourglass-outline", code: "biddingClosed" } : null;
    return { kind: "closes", tone: left <= URGENT_HOURS * HOUR ? "loss" : "warning", text: `Closes in ${durationText(left)}`, ...at, icon: "hourglass-outline", code: "closesIn", leftMs: left };
  }

  if (ipo.status === "closed") {
    // allotment has no fixed time of day, so it is counted in days
    if (isDay(ipo.allotment_date)) {
      const d = daysBetween(today, ipo.allotment_date);
      if (d >= 0 && d <= SHOW_WITHIN_DAYS) return { kind: "allotment", tone: "info", text: d === 0 ? "Allotment today" : d === 1 ? "Allotment tomorrow" : `Allotment in ${d} days`, when: dayLabel(ipo.allotment_date), whenDay: ipo.allotment_date.slice(0, 10), icon: "ribbon-outline", code: d === 0 ? "allotmentToday" : d === 1 ? "allotmentTomorrow" : "allotmentIn", days: d };
    }
    if (!isDay(ipo.listing_date) || !soon(ipo.listing_date)) return null;
    const left = istInstant(ipo.listing_date, LISTING_TIME) - nowMs;
    const when = `${dayLabel(ipo.listing_date)}, ${clock(LISTING_TIME)}`;
    const at = { when, whenDay: ipo.listing_date.slice(0, 10), whenTime: LISTING_TIME };
    if (left <= 0) return daysBetween(today, ipo.listing_date) === 0 ? { kind: "lists", tone: "info", text: "Listing today", ...at, icon: "trending-up-outline", code: "listingToday" } : null;
    return { kind: "lists", tone: "info", text: `Lists in ${durationText(left)}`, ...at, icon: "trending-up-outline", code: "listsIn", leftMs: left };
  }
  return null;
}

// ---- one shared clock for every row: all strips update together, once a minute
let now = Date.now();
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

export function subscribeMinute(listener: () => void): () => void {
  listeners.add(listener);
  if (!timer) {
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      listeners.forEach((l) => l());
    }, 30_000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}
export const currentMinute = (): number => now;
