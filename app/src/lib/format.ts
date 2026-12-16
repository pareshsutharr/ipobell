// Number / date formatting for the Indian market.
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import relativeTime from "dayjs/plugin/relativeTime";
import utc from "dayjs/plugin/utc";
// Hindi, Gujarati and Marathi wording for "5 minutes ago". Loading them does not change the default (English).
import gu from "dayjs/locale/gu";
import hi from "dayjs/locale/hi";
import mr from "dayjs/locale/mr";

import { currentLanguage, say } from "@/lib/wording";

dayjs.extend(relativeTime);
dayjs.extend(customParseFormat);
dayjs.extend(utc);
// registered on this dayjs (not the global default), so the web bundle finds them too
// dayjs's Marathi has no "ago" wording of its own, so it is added here
const mrRelative = { future: "%s मध्ये", past: "%s पूर्वी", s: "काही सेकंद", m: "एक मिनिट", mm: "%d मिनिटे", h: "एक तास", hh: "%d तास", d: "एक दिवस", dd: "%d दिवस", M: "एक महिना", MM: "%d महिने", y: "एक वर्ष", yy: "%d वर्षे" };
for (const l of [gu, hi, { ...mr, relativeTime: mrRelative }]) dayjs.locale(l, undefined, true);

const IST_OFFSET_MIN = 330;

/** Today's date in IST as YYYY-MM-DD. */
export function todayIST(): string {
  return dayjs().utcOffset(IST_OFFSET_MIN).format("YYYY-MM-DD");
}

/** Indian digit grouping: 12,34,567 */
export function groupIndian(intPart: string): string {
  const last3 = intPart.slice(-3);
  const rest = intPart.slice(0, -3);
  if (!rest) return last3;
  return rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + last3;
}

export function inr(n: number | null | undefined, opts: { decimals?: number; sign?: boolean } = {}): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const decimals = opts.decimals ?? (Number.isInteger(n) ? 0 : 2);
  const abs = Math.abs(n).toFixed(decimals);
  const [i, d] = abs.split(".");
  const body = groupIndian(i) + (d ? `.${d}` : "");
  const sign = n < 0 ? "-" : opts.sign && n > 0 ? "+" : "";
  return `${sign}₹${body}`;
}

/** ₹ crore with sensible compaction: 1200 → ₹1,200 Cr, 30187.65 → ₹30,188 Cr */
export function crore(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  if (n >= 1000) return `${inr(Math.round(n))} Cr`;
  return `${inr(Number(n.toFixed(n >= 100 ? 0 : 2)))} Cr`;
}

/** Compact rupee amount: 14985 → ₹14,985 ; 1003995 → ₹10.04 L ; 2.5Cr */
export function inrCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`;
  return inr(n);
}

export function pct(n: number | null | undefined, opts: { sign?: boolean; decimals?: number } = { sign: true }): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const d = opts.decimals ?? 2;
  const sign = n > 0 && opts.sign !== false ? "+" : "";
  return `${sign}${n.toFixed(d)}%`;
}

export function times(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  if (n >= 100) return `${Math.round(n)}x`;
  if (n >= 10) return `${n.toFixed(1)}x`;
  return `${n.toFixed(2)}x`;
}

export function compactNumber(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e7) return `${(n / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${(n / 1e5).toFixed(2)} L`;
  if (abs >= 1e3) return groupIndian(String(Math.round(n)));
  return String(n);
}

export function dateShort(d: string | null | undefined): string {
  if (!d) return say("shell.common.tba");
  return dayjs(d, "YYYY-MM-DD").locale(currentLanguage()).format("D MMM");
}

export function dateLong(d: string | null | undefined): string {
  if (!d) return say("shell.format.toBeAnnounced");
  return dayjs(d, "YYYY-MM-DD").locale(currentLanguage()).format("ddd, D MMM YYYY");
}

export function dateRange(a: string | null | undefined, b: string | null | undefined): string {
  if (!a && !b) return say("shell.format.datesTba");
  if (!a) return say("shell.format.till", { date: dateShort(b) });
  if (!b) return say("shell.format.from", { date: dateShort(a) });
  // month names in the chosen language ("12 दिस॰"); English is unchanged
  const da = dayjs(a, "YYYY-MM-DD").locale(currentLanguage());
  const db = dayjs(b, "YYYY-MM-DD").locale(currentLanguage());
  if (da.month() === db.month()) return `${da.format("D")}–${db.format("D MMM")}`;
  return `${da.format("D MMM")} – ${db.format("D MMM")}`;
}

/** Days from today (IST) to the date. 0 = today, negative = past. */
export function daysUntil(d: string | null | undefined): number | null {
  if (!d) return null;
  return dayjs(d, "YYYY-MM-DD").diff(dayjs(todayIST(), "YYYY-MM-DD"), "day");
}

export function relativeDay(d: string | null | undefined): string {
  const n = daysUntil(d);
  if (n === null) return say("shell.common.tba");
  if (n === 0) return say("shell.format.today");
  if (n === 1) return say("shell.format.tomorrow");
  if (n === -1) return say("shell.format.yesterday");
  if (n > 1) return say("shell.format.inDays", { n });
  return say("shell.format.daysAgo", { n: -n });
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "";
  // "5 minutes ago" in the chosen language; English stays exactly as before.
  return dayjs(iso).locale(currentLanguage()).fromNow();
}

export function dateTimeIST(iso: string | null | undefined): string {
  if (!iso) return "";
  return dayjs(iso).utcOffset(IST_OFFSET_MIN).locale(currentLanguage()).format("D MMM, h:mm A") + " IST";
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
