// Wording in the person's language for code that cannot always load lib/i18n: formatters, error messages, the
// notification channels and the shared UI kit. lib/i18n keeps the language on the phone (AsyncStorage), which plain
// unit tests do not have; there, and only there, the English wording is used. English comes from the same table
// lib/i18n uses, so the English text never differs.
import { en, type TranslationKey } from "@/lib/i18n/en";
import type { Language, Translate, Vars } from "@/lib/i18n";

type I18n = typeof import("@/lib/i18n");

let loaded: I18n | null | undefined;

function i18n(): I18n | null {
  if (loaded === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      loaded = require("@/lib/i18n") as I18n;
    } catch {
      loaded = null;
    }
  }
  return loaded;
}

const english: Translate = (key: TranslationKey, vars?: Vars) => {
  const text: string = en[key];
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole: string, name: string) => (name in vars ? String(vars[name]) : whole));
};

/** The language chosen in the app ("en" until it is known). */
export function currentLanguage(): Language {
  return i18n()?.useLanguage.getState().lang ?? "en";
}

/** `t(key)` in the language chosen right now, for code outside React. */
export const say: Translate = (key, vars) => {
  const m = i18n();
  return m ? m.translate(m.useLanguage.getState().lang, key, vars) : english(key, vars);
};

const useEnglish = (): Translate => english;

/** Same as useT(): the text redraws when the language changes. Falls back to English where lib/i18n cannot load. */
export function useSay(): Translate {
  const useWording = i18n()?.useT ?? useEnglish;
  return useWording();
}
