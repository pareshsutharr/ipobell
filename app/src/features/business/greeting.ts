import { englishT } from "@/features/business/kpi";
import type { Translate } from "@/lib/i18n";

/** "Good morning" and so on, from the hour on the phone (0–23). */
export function greetingFor(hour: number, t: Translate = englishT): string {
  if (hour < 12) return t("myBusiness.greet.morning");
  if (hour < 17) return t("myBusiness.greet.afternoon");
  return t("myBusiness.greet.evening");
}
