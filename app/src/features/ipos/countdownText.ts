// The countdown sentence in the person's language. `ipoCountdown` decides what is counted down to; this only words it.
import { clock, durationParts, type Countdown } from "@/features/ipos/countdown";
import type { Translate, TranslationKey } from "@/lib/i18n";
import { en } from "@/lib/i18n/en";

/**
 * The English wording, for plain functions called without a `t` (tests, and callers that have no language).
 * Screens pass their own `t` from useT(), so the words follow the language the person chose.
 */
export const english: Translate = (key, vars) => {
  const text: string = en[key];
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole: string, name: string) => (name in vars ? String(vars[name]) : whole));
};

/** "1 day 1 hr" / "1 दिन 1 घंटे" */
/** Short weekday and month names, Sunday and January first. Shared with the calendar. */
export const WEEKDAY_KEYS: TranslationKey[] = ["ipoList.cal.wd.sun", "ipoList.cal.wd.mon", "ipoList.cal.wd.tue", "ipoList.cal.wd.wed", "ipoList.cal.wd.thu", "ipoList.cal.wd.fri", "ipoList.cal.wd.sat"];
export const MONTH_SHORT_KEYS: TranslationKey[] = ["ipoList.cal.mon.jan", "ipoList.cal.mon.feb", "ipoList.cal.mon.mar", "ipoList.cal.mon.apr", "ipoList.cal.mon.may", "ipoList.cal.mon.jun", "ipoList.cal.mon.jul", "ipoList.cal.mon.aug", "ipoList.cal.mon.sep", "ipoList.cal.mon.oct", "ipoList.cal.mon.nov", "ipoList.cal.mon.dec"];

/** "Thu 19 Nov, 10:00 am" in the person's language (the same as `countdown.when` in English). */
export function countdownWhen(c: Pick<Countdown, "whenDay" | "whenTime">, t: Translate): string {
  const d = new Date(`${c.whenDay}T00:00:00Z`);
  const day = `${t(WEEKDAY_KEYS[d.getUTCDay()])} ${d.getUTCDate()} ${t(MONTH_SHORT_KEYS[d.getUTCMonth()])}`;
  return c.whenTime ? `${day}, ${clock(c.whenTime)}` : day;
}

export function durationLabel(ms: number, t: Translate): string {
  return durationParts(ms)
    .map((p) => (p.unit === "underMinute" ? t("time.underMinute") : t(`time.${p.unit}`, { n: p.n })))
    .join(" ");
}

export function countdownLabel(c: Countdown, t: Translate): string {
  switch (c.code) {
    case "opensIn":
    case "closesIn":
    case "listsIn":
      return t(`countdown.${c.code}`, { time: durationLabel(c.leftMs ?? 0, t) });
    case "allotmentIn":
      return t("countdown.allotmentIn", { n: c.days ?? 0 });
    default:
      return t(`countdown.${c.code}`);
  }
}
