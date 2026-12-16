// PAN (Permanent Account Number) helpers — pure, unit-tested.
import { englishT } from "@/features/applications/family";
import type { Translate } from "@/lib/i18n";

export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

/** Uppercase and strip whitespace so "abcde 1234 f" → "ABCDE1234F". */
export function normalizePan(input: string): string {
  return (input ?? "").toUpperCase().replace(/\s+/g, "");
}

export function isValidPan(input: string): boolean {
  return PAN_REGEX.test(normalizePan(input));
}

/** "••••1234" from a last-4 string or a full PAN. */
export function maskPan(panOrLast4: string | null | undefined): string {
  const s = normalizePan(panOrLast4 ?? "");
  if (!s) return "••••";
  return `••••${s.slice(-4)}`;
}

/** Progressive hint while typing: which character class is expected next. */
export function panInputHint(input: string, t: Translate = englishT): string | null {
  const s = normalizePan(input);
  if (s.length === 0) return null;
  if (s.length >= 10) return isValidPan(s) ? null : t("allotment.pan.format");
  const i = s.length;
  const expected = i < 5 || i === 9 ? "letter" : "digit";
  const got = s[i - 1];
  const prevOk = i < 5 ? /^[A-Z]+$/.test(s) : i <= 9 ? /^[A-Z]{5}[0-9]*$/.test(s) : true;
  if (!prevOk) return t("allotment.pan.format");
  void got;
  return expected === "letter" ? t("allotment.pan.moreLetters", { n: 10 - i }) : t("allotment.pan.moreDigits", { n: 10 - i });
}

/** Shown above the Save button wherever a PAN is entered. Saving is the user's consent to exactly this.
 *  Shown on screen as t("allotment.pan.consent"), whose English must stay word for word the same as this. */
export const PAN_CONSENT_TEXT =
  "By saving, you agree that we store this PAN encrypted on our servers and send it to the IPO's registrar only to check allotment status for IPOs you add. Remove it any time and it is deleted.";
