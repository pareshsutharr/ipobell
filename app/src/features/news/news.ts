// News headlines as the screen shows them. Pure: cleaning what the server sent, removing repeats, grouping by day.
import { englishT } from "@/features/news/topics";
import type { Translate } from "@/lib/i18n";

export interface NewsItem {
  id: string;
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  /** The publisher's own picture, shown from the publisher's server. */
  imageUrl: string | null;
  kind: "article" | "video";
  /** The publisher's own short summary, when its feed gives one. Never the article. */
  summary: string | null;
}

const IST_OFFSET_MIN = 330;

/** Rows from the server → items the screen can trust. A row without an https link, a title or a time is dropped. */
export function sanitizeNews(input: unknown): NewsItem[] {
  if (!Array.isArray(input)) return [];
  const out: NewsItem[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const title = typeof r.title === "string" ? r.title.trim() : "";
    const source = typeof r.source === "string" ? r.source.trim() : "";
    const url = typeof r.url === "string" ? r.url.trim() : "";
    const publishedAt = typeof r.published_at === "string" ? r.published_at : "";
    if (!title || !source || !/^https:\/\/[^\s]+$/i.test(url) || Number.isNaN(Date.parse(publishedAt))) continue;
    const image = typeof r.image_url === "string" && /^https:\/\/[^\s]+$/i.test(r.image_url) ? r.image_url : null;
    out.push({ id: String(r.id ?? `${url}`), title, source, url, publishedAt, imageUrl: image, kind: r.kind === "video" ? "video" : "article", summary: typeof r.summary === "string" && r.summary.trim().length >= 40 ? r.summary.trim().slice(0, 520) : null });
  }
  return out;
}

const titleKey = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * The same story is often carried by several publishers word for word. Keep one of each, in the place of the
 * first (newest); if a later copy has a picture and the first does not, the copy with the picture is shown there.
 */
export function dedupeNews(items: NewsItem[]): NewsItem[] {
  const at = new Map<string, number>();
  const out: NewsItem[] = [];
  for (const i of items) {
    const k = titleKey(i.title);
    const seen = at.get(k);
    if (seen === undefined) {
      at.set(k, out.length);
      out.push(i);
    } else if (!out[seen].imageUrl && i.imageUrl) {
      out[seen] = { ...i, publishedAt: out[seen].publishedAt };
    }
  }
  return out;
}

export interface NewsDay {
  /** "Today", "Yesterday" or "17 Nov 2026" */
  heading: string;
  items: NewsItem[];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The calendar day in India (YYYY-MM-DD) of a moment in time. */
function istDay(ms: number): string {
  return new Date(ms + IST_OFFSET_MIN * 60_000).toISOString().slice(0, 10);
}

/** Newest first, split by the day the headline was published (IST). */
export function groupByDay(items: NewsItem[], now: Date = new Date(), t: Translate = englishT): NewsDay[] {
  const today = istDay(now.getTime());
  const yesterday = istDay(now.getTime() - 86_400_000);
  const sorted = [...items].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  const days: NewsDay[] = [];
  let current = "";
  for (const item of sorted) {
    const key = istDay(Date.parse(item.publishedAt));
    if (key !== current) {
      current = key;
      const heading = key === today ? t("news.day.today") : key === yesterday ? t("news.day.yesterday") : `${Number(key.slice(8))} ${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
      days.push({ heading, items: [] });
    }
    days[days.length - 1].items.push(item);
  }
  return days;
}

/** "5 min ago", "3 h ago", "2 d ago": short enough to sit beside the publisher's name. */
export function shortAgo(iso: string, now: Date = new Date(), t: Translate = englishT): string {
  const mins = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60_000));
  if (mins < 1) return t("news.ago.now");
  if (mins < 60) return t("news.ago.min", { n: mins });
  const hours = Math.round(mins / 60);
  if (hours < 24) return t("news.ago.hours", { n: hours });
  return t("news.ago.days", { n: Math.round(hours / 24) });
}
