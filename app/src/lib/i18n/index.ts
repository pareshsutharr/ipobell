// The app's language: English, Hindi, Gujarati or Marathi. The choice is kept on the phone.
// Wording lives in en.ts (the source) and hi.ts / gu.ts / mr.ts; a key a language lacks is shown in English.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback } from "react";
import { create } from "zustand";

import { en, type TranslationKey } from "./en";
import { gu } from "./gu";
import { hi } from "./hi";
import { mr } from "./mr";

export type { TranslationKey } from "./en";

export const LANGUAGES = [
  { code: "en", name: "English", native: "English" },
  { code: "hi", name: "Hindi", native: "हिन्दी" },
  { code: "gu", name: "Gujarati", native: "ગુજરાતી" },
  { code: "mr", name: "Marathi", native: "मराठी" },
] as const;
export type Language = (typeof LANGUAGES)[number]["code"];

export const DEFAULT_LANGUAGE: Language = "en";
export const LANGUAGE_STORAGE_KEY = "ipobell.language.v1";

const TABLES: Record<Language, Partial<Record<TranslationKey, string>>> = { en, hi, gu, mr };

export function isLanguage(v: unknown): v is Language {
  return typeof v === "string" && LANGUAGES.some((l) => l.code === v);
}

export type Vars = Record<string, string | number>;
export type Translate = (key: TranslationKey, vars?: Vars) => string;

/** The wording for a key in a language, with {name} places filled in. Falls back to English, never to an empty string. */
export function translate(lang: Language, key: TranslationKey, vars?: Vars): string {
  const text = TABLES[lang]?.[key] || en[key];
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole: string, name: string) => (name in vars ? String(vars[name]) : whole));
}

export function translator(lang: Language): Translate {
  return (key, vars) => translate(lang, key, vars);
}

interface LanguageState {
  lang: Language;
  /** True once the saved choice has been read from the phone. */
  ready: boolean;
  setLang: (lang: Language) => void;
  hydrate: () => Promise<void>;
}

export const useLanguage = create<LanguageState>((set, get) => ({
  lang: DEFAULT_LANGUAGE,
  ready: false,
  setLang: (lang) => {
    if (!isLanguage(lang)) return;
    set({ lang });
    AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, lang).catch(() => undefined);
  },
  hydrate: async () => {
    if (get().ready) return;
    try {
      const saved = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY);
      set({ lang: isLanguage(saved) ? saved : get().lang, ready: true });
    } catch {
      set({ ready: true });
    }
  },
}));

/** `t("home.news")` in the language the person chose. Screens that use it redraw when the language changes. */
export function useT(): Translate {
  const lang = useLanguage((s) => s.lang);
  return useCallback<Translate>((key, vars) => translate(lang, key, vars), [lang]);
}
