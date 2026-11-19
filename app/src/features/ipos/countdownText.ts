// The countdown sentence in the person's language. `ipoCountdown` decides what is counted down to; this only words it.
import { durationParts, type Countdown } from "@/features/ipos/countdown";
import type { Translate } from "@/lib/i18n";

/** "1 day 1 hr" / "1 दिन 1 घंटे" */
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
