// "Today in your industry": one story for business owners, like an Instagram story, on their home screen.
// It plays the news from the owner's own industry, then IPOs in that industry, then SME IPO news, and ends
// with a card where they can ask the Be IPO Ready team anything. Pure: no network, no storage.
import type { IpoListItem } from "@/features/ipos/types";
import type { NewsItem } from "@/features/news/news";
import { NEWS_TOPICS } from "@/features/news/topics";
import type { Translate } from "@/lib/i18n";
import { say } from "@/lib/wording";

export interface NewsStoryCard {
  kind: "news";
  id: string;
  newsId: string;
  title: string;
  summary: string | null;
  source: string;
  imageUrl: string | null;
  publishedAt: string;
  url: string;
  video: boolean;
}

export interface IpoStoryCard {
  kind: "ipo";
  id: string;
  ipo: IpoListItem;
  /** In the owner's own sector (not a stand-in from another one). */
  own: boolean;
}

export interface AskStoryCard {
  kind: "ask";
  id: "ask";
}

export type StoryCard = NewsStoryCard | IpoStoryCard | AskStoryCard;

export interface StoryGroup {
  key: string;
  /** Under the ring: one or two short words. */
  label: string;
  /** At the top of the open story. */
  title: string;
  icon: "newspaper-outline" | "rocket-outline" | "trending-up-outline" | "chatbubbles-outline";
  from: string;
  to: string;
  stories: StoryCard[];
}

/** How long one story stays on screen before the next. */
export const STORY_MS = 6500;
/** At most this many cards from each part, so the whole story stays short (about a minute and a half). */
export const MAX_NEWS = 6;
export const MAX_IPOS = 4;
export const MAX_SME = 3;
/** News newer than this counts as "today". */
const FRESH_MS = 36 * 60 * 60 * 1000;

// The KPI dashboard's categories and industries, matched to a news topic.
const CATEGORY_TOPIC: Record<string, string> = {
  "Textile / Apparel": "textile",
  Chemicals: "chemicals",
  "Food processing": "agro",
  Pharmaceuticals: "pharma",
  "Engineering goods": "manufacturing",
  "E-commerce": "retail",
  "Retail stores": "retail",
};
const INDUSTRY_TOPIC: Record<string, string> = { healthcare: "pharma", manufacturing: "manufacturing", retail: "retail", it: "it" };

/** Colours for each topic's stories, from top to bottom, used when a story has no picture. */
const TOPIC_COLORS: Record<string, [string, string]> = {
  textile: ["#9D174D", "#3B0A24"],
  chemicals: ["#0E7490", "#062A33"],
  pharma: ["#0F766E", "#052E2B"],
  manufacturing: ["#B45309", "#3A1A04"],
  infrastructure: ["#57534E", "#1C1917"],
  financial: ["#1D4ED8", "#0B1B4D"],
  it: ["#4338CA", "#15124A"],
  retail: ["#C2410C", "#3D1505"],
  agro: ["#3F6212", "#152006"],
  energy: ["#15803D", "#06290F"],
  fmcg: ["#BE123C", "#3F0614"],
  sme: ["#6D28D9", "#1E0B45"],
  ipo: ["#174072", "#07172E"],
};

export const colorsFor = (topic: string | null): [string, string] => TOPIC_COLORS[topic ?? ""] ?? TOPIC_COLORS.ipo;

const topicByKey = (key: string | null) => NEWS_TOPICS.find((t) => t.key === key) ?? null;

export interface OwnerContext {
  /** The sector the owner gave when they joined ("Textile / Apparel"). */
  sector?: string | null;
  /** The dashboard's industry and category, when they set one up. */
  industry?: string | null;
  category?: string | null;
}

/** The news topic for this owner: the sector they gave first, then the dashboard's category, then its industry. */
export function storyTopic(owner: OwnerContext): string | null {
  const sector = owner.sector?.trim().toLowerCase();
  const fromSector = sector ? NEWS_TOPICS.find((t) => t.label.toLowerCase() === sector)?.key : undefined;
  if (fromSector && fromSector !== "ipo") return fromSector;
  if (owner.category && CATEGORY_TOPIC[owner.category]) return CATEGORY_TOPIC[owner.category];
  if (owner.industry && INDUSTRY_TOPIC[owner.industry]) return INDUSTRY_TOPIC[owner.industry];
  return null;
}

/** The sector name IPOs are filed under for a topic ("Textile / Apparel"), or null. */
export function sectorOfTopic(topic: string | null): string | null {
  const t = topicByKey(topic);
  return t && t.key !== "ipo" && t.key !== "sme" ? t.label : null;
}

/** A short name for the ring ("Textile"). */
export function shortName(topic: string | null): string {
  const t = topicByKey(topic);
  return t ? t.short : "Business";
}

/** Today's stories first; if there are fewer than three from today, the newest ones whatever their age. */
export function freshNews(items: NewsItem[], now: Date, max = MAX_NEWS): NewsItem[] {
  const fresh = items.filter((i) => now.getTime() - Date.parse(i.publishedAt) < FRESH_MS);
  return (fresh.length >= 3 ? fresh : items).slice(0, max);
}

const newsCard = (i: NewsItem): NewsStoryCard => ({
  kind: "news",
  id: `n:${i.id}`,
  newsId: i.id,
  title: i.title,
  summary: i.summary,
  source: i.source,
  imageUrl: i.imageUrl,
  publishedAt: i.publishedAt,
  url: i.url,
  video: i.kind === "video",
});

export interface StoryInput {
  topic: string | null;
  industryNews: NewsItem[];
  /** IPOs open or coming soon in the owner's sector. */
  sectorIpos: IpoListItem[];
  /** IPOs open or coming soon in any sector, used when there are none in the owner's. */
  otherIpos: IpoListItem[];
  smeNews: NewsItem[];
  now: Date;
}

/** The parts of the story, in order. A part with nothing in it is left out; "Ask us" is always last. */
export function buildGroups(input: StoryInput): StoryGroup[] {
  const { topic, now } = input;
  const name = shortName(topic);
  const [from, to] = colorsFor(topic);
  const groups: StoryGroup[] = [];

  const industry = topic ? freshNews(input.industryNews, now) : [];
  if (industry.length) groups.push({ key: "industry", label: name, title: `${name} today`, icon: "newspaper-outline", from, to, stories: industry.map(newsCard) });

  const own = input.sectorIpos.length > 0;
  const ipos = (own ? input.sectorIpos : input.otherIpos).slice(0, own ? MAX_IPOS : 3);
  if (ipos.length) {
    groups.push({
      key: "ipos",
      label: own ? `${name} IPOs` : "IPOs now",
      title: own ? `${name} IPOs` : "IPOs open and coming",
      icon: "rocket-outline",
      from: "#D4A440",
      to: "#7A5A12",
      stories: ipos.map((ipo) => ({ kind: "ipo", id: `i:${ipo.id}`, ipo, own })),
    });
  }

  const taken = new Set(industry.map((i) => i.id));
  const sme = freshNews(input.smeNews.filter((i) => !taken.has(i.id)), now, MAX_SME);
  const [sFrom, sTo] = colorsFor("sme");
  if (sme.length) groups.push({ key: "sme", label: "SME IPOs", title: "SME IPO buzz", icon: "trending-up-outline", from: sFrom, to: sTo, stories: sme.map(newsCard) });

  groups.push({ key: "ask", label: "Ask us", title: "Be IPO Ready team", icon: "chatbubbles-outline", from: "#0F2D52", to: "#07172E", stories: [{ kind: "ask", id: "ask" }] });
  return groups;
}

export interface PlayItem {
  card: StoryCard;
  /** Which part it belongs to (for the title and colours at the top). */
  group: number;
  /** Its place in the whole story, and how many cards the story has, for the bars at the top. */
  index: number;
  count: number;
}

/** Every card of every part, in order, ending with "Ask us", so the last thing an owner sees is the way to reach the team. */
export function playList(groups: StoryGroup[]): PlayItem[] {
  const cards: { card: StoryCard; group: number }[] = [];
  groups.forEach((g, gi) => g.stories.forEach((card) => cards.push({ card, group: gi })));
  return cards.map((c, index) => ({ ...c, index, count: cards.length }));
}

/** Where the story opens: the first card not seen yet, or the start when everything has been seen. */
export function firstUnseen(list: PlayItem[], seen: ReadonlySet<string>): number {
  const i = list.findIndex((p) => p.card.kind !== "ask" && !seen.has(p.card.id));
  return i < 0 ? 0 : i;
}

export interface StorySummary {
  /** Cards with news or an IPO (not counting "Ask us"). */
  total: number;
  /** Of those, how many this person has not seen yet. */
  unseen: number;
  /** The first headline or IPO name, as a taste on the home screen. */
  preview: string | null;
  /** A picture for the circle: the first news photo. An IPO logo is left out, as it would look like the owner's own brand. */
  picture: string | null;
}

export function summarize(groups: StoryGroup[], seen: ReadonlySet<string>): StorySummary {
  const cards = groups.flatMap((g) => g.stories).filter((c): c is NewsStoryCard | IpoStoryCard => c.kind !== "ask");
  const firstNew = cards.find((c) => !seen.has(c.id)) ?? cards[0];
  const preview = !firstNew ? null : firstNew.kind === "news" ? firstNew.title : (firstNew.ipo.display_name ?? firstNew.ipo.name);
  const pic = cards.map((c) => (c.kind === "news" ? c.imageUrl : null)).find(Boolean) ?? null;
  return { total: cards.length, unseen: cards.filter((c) => !seen.has(c.id)).length, preview, picture: pic };
}

/** A part's title at the top of the open story, in the person's language ("Textile today"). */
export function groupTitle(g: StoryGroup, topic: string | null, t: Translate = say): string {
  const name = shortName(topic);
  switch (g.key) {
    case "industry":
      return t("shell.story.industryToday", { name });
    case "ipos":
      return g.stories.some((s) => s.kind === "ipo" && s.own) ? t("shell.story.sectorIpos", { name }) : t("shell.story.iposOpenComing");
    case "sme":
      return t("shell.story.smeBuzz");
    case "ask":
      return t("shell.story.team");
    default:
      return g.title;
  }
}

/** One line under an IPO's name: dates and price. */
export function ipoLine(ipo: IpoListItem, short: (d: string | null) => string, t: Translate = say): string {
  const parts: string[] = [];
  if (ipo.status === "open") parts.push(ipo.close_date ? t("shell.story.openTill", { date: short(ipo.close_date) }) : t("shell.story.openNow"));
  else if (ipo.dates_tba || !ipo.open_date) parts.push(t("card.datesTba"));
  else parts.push(t("shell.story.opens", { date: short(ipo.open_date) }));
  if (ipo.price_band) parts.push(`₹${ipo.price_band.replace(/^₹\s*/, "")}`);
  return parts.join(" · ");
}

/** The message sent to the team when an owner replies to a story. */
export function replyPayload(card: StoryCard): Record<string, string> {
  if (card.kind === "news") return { Tool: "Stories", Story: card.title.slice(0, 200), Link: card.url };
  if (card.kind === "ipo") return { Tool: "Stories", IPO: card.ipo.display_name ?? card.ipo.name, Slug: card.ipo.slug };
  return { Tool: "Stories" };
}

/** Ready-made questions on the "Ask us" card. */
export const ASK_STARTERS = ["Is my company ready for an IPO?", "How much could we raise?", "What does an SME IPO cost?", "How long does listing take?"];
