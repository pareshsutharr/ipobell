/// <reference types="node" />
import { describe, expect, it, jest } from "@jest/globals";
import * as fs from "fs";
import * as path from "path";

import { ipoCountdown, durationParts, durationText } from "@/features/ipos/countdown";
import { countdownLabel, durationLabel } from "@/features/ipos/countdownText";
import { DEFAULT_LANGUAGE, isLanguage, LANGUAGES, translate, translator, useLanguage, type Language, type TranslationKey } from "@/lib/i18n";
import { en } from "@/lib/i18n/en";
import { gu } from "@/lib/i18n/gu";
import { hi } from "@/lib/i18n/hi";
import { mr } from "@/lib/i18n/mr";

const mockStore: Record<string, string> = {};
jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(async (k: string) => mockStore[k] ?? null),
  setItem: jest.fn(async (k: string, v: string) => {
    mockStore[k] = v;
  }),
}));

const keys = Object.keys(en) as TranslationKey[];
const tables: Record<Exclude<Language, "en">, Partial<Record<TranslationKey, string>>> = { hi, gu, mr };
const places = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const SCRIPT: Record<Exclude<Language, "en">, RegExp> = { hi: /[ऀ-ॿ]/, mr: /[ऀ-ॿ]/, gu: /[઀-૿]/ };

describe("the wording files", () => {
  it("offer English, Hindi, Gujarati and Marathi, with English as the default", () => {
    expect(LANGUAGES.map((l) => l.code)).toEqual(["en", "hi", "gu", "mr"]);
    expect(DEFAULT_LANGUAGE).toBe("en");
    expect(isLanguage("gu")).toBe(true);
    expect(isLanguage("fr")).toBe(false);
    expect(isLanguage(null)).toBe(false);
  });

  it.each(Object.keys(tables) as (keyof typeof tables)[])("%s has every phrase, none empty, none left in English by mistake", (code) => {
    const table = tables[code];
    expect(Object.keys(table).sort()).toEqual([...keys].sort());
    for (const k of keys) {
      const text = table[k] as string;
      expect(text.trim().length).toBeGreaterThan(0);
      expect(SCRIPT[code].test(text)).toBe(true); // written in that language's own script
    }
  });

  it.each(Object.keys(tables) as (keyof typeof tables)[])("%s keeps every {place} the app fills in", (code) => {
    for (const k of keys) expect({ key: k, places: places(tables[code][k] as string) }).toEqual({ key: k, places: places(en[k]) });
  });

  it("no translation is written in the wrong script", () => {
    for (const k of keys) {
      expect(/[઀-૿]/.test(hi[k] as string)).toBe(false);
      expect(/[઀-૿]/.test(mr[k] as string)).toBe(false);
      expect(/[ऀ-ॿ]/.test(gu[k] as string)).toBe(false);
    }
  });

  it("Hindi and Marathi are not copies of each other", () => {
    const same = keys.filter((k) => hi[k] === mr[k]);
    expect(same.length).toBeLessThan(keys.length / 4); // shared words such as "बंद" are fine; a copied file is not
  });

  it("no phrase promises a result or tells anyone to buy", () => {
    // "हमी" (guarantee) only as a whole word: "नेहमी" (always) contains it and is fine
    const banned = /guarantee|sure shot|पक्का मुनाफ़ा|ખાતરી|(^|[^ऀ-ॿ])हमी/i;
    expect("नेहमी").not.toMatch(banned);
    expect("परताव्याची हमी").toMatch(banned);
    for (const table of [en, hi, gu, mr]) for (const text of Object.values(table)) expect(text).not.toMatch(banned);
  });
});

describe("translate", () => {
  it("gives the phrase in the language asked for", () => {
    expect(translate("en", "home.news")).toBe("News");
    expect(translate("hi", "home.news")).toBe("समाचार");
    expect(translate("gu", "home.news")).toBe("સમાચાર");
    expect(translate("mr", "home.news")).toBe("बातम्या");
  });

  it("fills in the places, and leaves one it was not given untouched", () => {
    expect(translate("en", "card.allotmentListing", { allotment: "21 Nov", listing: "25 Nov" })).toBe("Allotment 21 Nov · Listing 25 Nov");
    expect(translate("hi", "countdown.allotmentIn", { n: 3 })).toBe("3 दिन में अलॉटमेंट");
    expect(translate("en", "card.listedOn", {})).toBe("Listed {date}");
  });

  it("falls back to English when a language lacks a phrase", () => {
    const saved = hi["home.forum"];
    delete (hi as Record<string, string>)["home.forum"];
    expect(translate("hi", "home.forum")).toBe("Forum");
    (hi as Record<string, string>)["home.forum"] = saved as string;
    expect(translate("xx" as Language, "home.forum")).toBe("Forum");
  });
});

describe("the chosen language", () => {
  it("is remembered on the phone and read back at start-up", async () => {
    useLanguage.setState({ lang: "en", ready: false });
    useLanguage.getState().setLang("gu");
    expect(useLanguage.getState().lang).toBe("gu");
    expect(mockStore["ipobell.language.v1"]).toBe("gu");
    useLanguage.setState({ lang: "en", ready: false });
    await useLanguage.getState().hydrate();
    expect(useLanguage.getState()).toMatchObject({ lang: "gu", ready: true });
  });

  it("ignores a saved value it does not know, and a language that is not offered", async () => {
    mockStore["ipobell.language.v1"] = "klingon";
    useLanguage.setState({ lang: "en", ready: false });
    await useLanguage.getState().hydrate();
    expect(useLanguage.getState().lang).toBe("en");
    useLanguage.getState().setLang("fr" as Language);
    expect(useLanguage.getState().lang).toBe("en");
  });
});

describe("the countdown in each language", () => {
  const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
  const tEn = translator("en");

  it("in English says exactly what the countdown itself says, for every length of time", () => {
    for (const ms of [0, 30_000, MIN, 12 * MIN, HOUR, 3 * HOUR + 20 * MIN, DAY, DAY + HOUR, DAY + 23 * HOUR, 2 * DAY, 2 * DAY + 11 * HOUR, 2 * DAY + 12 * HOUR, 6 * DAY]) {
      expect(durationLabel(ms, tEn)).toBe(durationText(ms));
    }
    expect(durationParts(DAY + HOUR)).toEqual([{ unit: "day", n: 1 }, { unit: "hr", n: 1 }]);
  });

  it("words every kind of countdown, and in English matches the original text", () => {
    const now = Date.parse("2026-11-19T06:00:00Z"); // 11:30 IST
    const rows = [
      { status: "upcoming", open_date: "2026-11-20", close_date: "2026-11-24", allotment_date: null, listing_date: null, dates_tba: false },
      { status: "upcoming", open_date: "2026-11-19", close_date: "2026-11-23", allotment_date: null, listing_date: null, dates_tba: false },
      { status: "open", open_date: "2026-11-17", close_date: "2026-11-19", allotment_date: null, listing_date: null, dates_tba: false },
      { status: "closed", open_date: null, close_date: null, allotment_date: "2026-11-19", listing_date: "2026-11-23", dates_tba: false },
      { status: "closed", open_date: null, close_date: null, allotment_date: "2026-11-20", listing_date: "2026-11-24", dates_tba: false },
      { status: "closed", open_date: null, close_date: null, allotment_date: "2026-11-22", listing_date: "2026-11-25", dates_tba: false },
      { status: "closed", open_date: null, close_date: null, allotment_date: null, listing_date: "2026-11-20", dates_tba: false },
    ] as const;
    const seen = new Set<string>();
    for (const row of rows) {
      const c = ipoCountdown(row as never, now);
      expect(c).not.toBeNull();
      if (!c) continue;
      seen.add(c.code);
      expect(countdownLabel(c, tEn)).toBe(c.text);
      for (const lang of ["hi", "gu", "mr"] as const) {
        const text = countdownLabel(c, translator(lang));
        expect(text).not.toBe(c.text);
        expect(text).not.toMatch(/[{}]/);
        expect(SCRIPT[lang].test(text)).toBe(true);
      }
    }
    expect([...seen].sort()).toEqual(["allotmentIn", "allotmentToday", "allotmentTomorrow", "closesIn", "listsIn", "openingNow", "opensIn"]);
    expect(countdownLabel(ipoCountdown(rows[0] as never, now)!, translator("hi"))).toBe("22 घंटे 30 मिनट में खुलेगा");
  });
});

describe("the screens", () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");

  it("the language can be chosen on the welcome screen and in Profile, and is loaded at start-up", () => {
    expect(read("app", "welcome.tsx")).toContain("LANGUAGES.map");
    expect(read("app", "(tabs)", "(profile)", "profile.tsx")).toContain('router.push("/language")');
    expect(read("app", "_layout.tsx")).toContain("useLanguage.getState().hydrate()");
    expect(fs.existsSync(path.join(__dirname, "..", "app", "(tabs)", "(home,watchlist,allotment,profile,business)", "language.tsx"))).toBe(true);
  });

  it("every phrase asked for by a screen exists", () => {
    const files = ["app/welcome.tsx", "app/choose-role.tsx", "app/(tabs)/_layout.tsx", "app/(tabs)/(home)/index.tsx", "app/(tabs)/(profile)/profile.tsx", "app/(tabs)/(home,watchlist,allotment,profile,business)/language.tsx", "features/ipos/components/IpoCard.tsx", "features/ipos/countdownText.ts"];
    const used = new Set<string>();
    for (const f of files) for (const m of read(...f.split("/")).matchAll(/\bt\("([a-zA-Z0-9.]+)"/g)) used.add(m[1]);
    for (const m of (read("app", "welcome.tsx") + read("app", "choose-role.tsx")).matchAll(/"((?:welcome|role)\.[a-zA-Z0-9.]+)"/g)) used.add(m[1]);
    expect(used.size).toBeGreaterThan(40);
    for (const k of used) expect(keys).toContain(k);
  });

  it("the legal line on the welcome screen is not machine translated", () => {
    expect(read("app", "welcome.tsx")).toContain("Information only, not investment advice.");
  });
});
