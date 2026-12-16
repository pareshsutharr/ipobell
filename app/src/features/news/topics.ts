// The topics of the News screen. The server reads one feed per topic (supabase/functions/_shared/news.ts keeps
// the same keys and labels; a test keeps the two lists in step). The English labels here are data (matched against
// sector names); the screens show topicLabel / topicShort, which come from the translation tables.
import type { Translate, TranslationKey } from "@/lib/i18n";
import { newsEn } from "@/lib/i18n/areas/news";

export interface NewsTopic {
  key: string;
  label: string;
  /** Short name for the filter chips. */
  short: string;
}

export const NEWS_TOPICS: NewsTopic[] = [
  { key: "ipo", label: "All IPO news", short: "All" },
  { key: "sme", label: "SME IPOs", short: "SME" },
  { key: "manufacturing", label: "Manufacturing / Engineering", short: "Manufacturing" },
  { key: "infrastructure", label: "Infrastructure / EPC", short: "Infrastructure" },
  { key: "pharma", label: "Pharma / Healthcare", short: "Pharma" },
  { key: "financial", label: "Financial Services / NBFC", short: "Financial" },
  { key: "it", label: "IT / Software Services", short: "IT" },
  { key: "retail", label: "Retail / E-commerce", short: "Retail" },
  { key: "textile", label: "Textile / Apparel", short: "Textile" },
  { key: "chemicals", label: "Chemicals / Specialty", short: "Chemicals" },
  { key: "agro", label: "Agro / Food Processing", short: "Agro" },
  { key: "energy", label: "Renewable Energy", short: "Energy" },
  { key: "fmcg", label: "FMCG / Consumer Goods", short: "FMCG" },
];

export const DEFAULT_TOPIC = "ipo";

/** Videos from the YouTube channels our team has chosen. Not a search topic, so it is not in the list above. */
export const VIDEO_TOPIC: NewsTopic = { key: "videos", label: "IPO videos", short: "Videos" };

/** The filter chips, in the order shown: all news, videos, then SME and the sectors. */
export const NEWS_CHIPS: NewsTopic[] = [NEWS_TOPICS[0], VIDEO_TOPIC, ...NEWS_TOPICS.slice(1)];

export function isTopic(key: unknown): key is string {
  return typeof key === "string" && (key === "videos" || key === "mine" || NEWS_TOPICS.some((t) => t.key === key));
}

/** English wording from the news area, for pure helpers called without the person's language. */
export const englishT: Translate = (key, vars) => {
  const text = (newsEn as Record<string, string>)[key] ?? key;
  return vars ? text.replace(/\{(\w+)\}/g, (whole: string, name: string) => (name in vars ? String(vars[name]) : whole)) : text;
};

/** The topic's name in the person's language ("Pharma / Healthcare"). The key itself is what is stored. */
export function topicLabel(key: string, t: Translate = englishT): string {
  const k = `news.topic.${key}`;
  return k in newsEn ? t(k as TranslationKey) : key;
}

/** The short name for the filter chips ("Pharma"). */
export function topicShort(key: string, t: Translate = englishT): string {
  const k = `news.topicShort.${key}`;
  return k in newsEn ? t(k as TranslationKey) : key;
}

/** The news topic for a sector name as the rest of the app writes it ("Pharma / Healthcare"). Null for "Other" or anything unknown. */
export function topicForSector(sector: string | null | undefined): string | null {
  if (!sector) return null;
  const want = sector.trim().toLowerCase();
  return NEWS_TOPICS.find((t) => t.label.toLowerCase() === want)?.key ?? null;
}
