import { describe, expect, it } from "@jest/globals";
import type { IpoListItem } from "@/features/ipos/types";
import type { NewsItem } from "@/features/news/news";
import { buildGroups, firstUnseen, freshNews, ipoLine, playList, replyPayload, sectorOfTopic, shortName, storyTopic, summarize } from "@/features/stories/stories";

const now = new Date("2026-12-09T10:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();
const news = (id: string, h: number, extra: Partial<NewsItem> = {}): NewsItem => ({ id, title: `Story ${id} headline here`, source: "Mint", url: `https://x.com/${id}`, publishedAt: hoursAgo(h), imageUrl: null, kind: "article", summary: null, ...extra });
const ipo = (id: string, extra: Partial<IpoListItem> = {}) => ({ id, slug: `ipo-${id}`, name: `IPO ${id}`, display_name: null, board: "sme", status: "upcoming", dates_tba: false, open_date: "2026-12-12", close_date: "2026-12-16", price_band: "90-95", ...extra }) as IpoListItem;

describe("storyTopic", () => {
  it("uses the sector given at sign-up first", () => {
    expect(storyTopic({ sector: "Textile / Apparel", industry: "it", category: "IT services" })).toBe("textile");
  });
  it("falls back to the dashboard category, then the industry", () => {
    expect(storyTopic({ industry: "manufacturing", category: "Textile / Apparel" })).toBe("textile");
    expect(storyTopic({ industry: "manufacturing", category: "Other manufacturing" })).toBe("manufacturing");
    expect(storyTopic({ industry: "healthcare", category: "Clinic / Day care" })).toBe("pharma");
  });
  it("is null when nothing says", () => {
    expect(storyTopic({})).toBeNull();
    expect(storyTopic({ sector: "Other", industry: "hotels", category: "Resort" })).toBeNull();
  });
});

describe("names", () => {
  it("gives the IPO sector and a short name for a topic", () => {
    expect(sectorOfTopic("textile")).toBe("Textile / Apparel");
    expect(sectorOfTopic("sme")).toBeNull();
    expect(sectorOfTopic(null)).toBeNull();
    expect(shortName("textile")).toBe("Textile");
    expect(shortName(null)).toBe("Business");
  });
});

describe("freshNews", () => {
  it("keeps today's stories when there are at least three", () => {
    const items = [news("a", 1), news("b", 5), news("c", 20), news("d", 80)];
    expect(freshNews(items, now).map((i) => i.id)).toEqual(["a", "b", "c"]);
  });
  it("shows the newest whatever their age when today is thin", () => {
    const items = [news("a", 1), news("b", 90), news("c", 120)];
    expect(freshNews(items, now).map((i) => i.id)).toEqual(["a", "b", "c"]);
  });
});

describe("buildGroups", () => {
  it("makes industry, sector IPO, SME and Ask rings in that order", () => {
    const groups = buildGroups({ topic: "textile", industryNews: [news("a", 1), news("b", 2), news("c", 3)], sectorIpos: [ipo("1")], otherIpos: [ipo("9")], smeNews: [news("a", 1), news("s", 2)], now });
    expect(groups.map((g) => g.key)).toEqual(["industry", "ipos", "sme", "ask"]);
    expect(groups[0].title).toBe("Textile today");
    expect(groups[1].label).toBe("Textile IPOs");
    expect(groups[1].stories).toHaveLength(1);
    expect(groups[1].stories[0]).toMatchObject({ kind: "ipo", own: true });
    // a story already in the industry ring is not repeated in the SME ring
    expect(groups[2].stories.map((s) => s.id)).toEqual(["n:s"]);
  });
  it("shows IPOs from any sector when none are in the owner's, and leaves out empty rings", () => {
    const groups = buildGroups({ topic: null, industryNews: [news("a", 1)], sectorIpos: [], otherIpos: [ipo("9")], smeNews: [], now });
    expect(groups.map((g) => g.key)).toEqual(["ipos", "ask"]);
    expect(groups[0].label).toBe("IPOs now");
  });
  it("always has Ask us, even with nothing else", () => {
    expect(buildGroups({ topic: "textile", industryNews: [], sectorIpos: [], otherIpos: [], smeNews: [], now }).map((g) => g.key)).toEqual(["ask"]);
  });
});

describe("one story", () => {
  const groups = buildGroups({ topic: "textile", industryNews: [news("a", 1, { imageUrl: "https://img/a.jpg" }), news("b", 2), news("c", 3)], sectorIpos: [ipo("1"), ipo("2")], otherIpos: [], smeNews: [news("s", 2)], now });
  const list = playList(groups);
  it("plays every part in order and ends with Ask us", () => {
    expect(list.map((p) => p.card.id)).toEqual(["n:a", "n:b", "n:c", "i:1", "i:2", "n:s", "ask"]);
    expect(list[4]).toMatchObject({ index: 4, count: 7, group: 1 });
  });
  it("opens at the first card not seen yet, or the start when all are seen", () => {
    expect(firstUnseen(list, new Set(["n:a", "n:b"]))).toBe(2);
    expect(firstUnseen(list, new Set(["n:a", "n:b", "n:c", "i:1", "i:2", "n:s"]))).toBe(0);
  });
  it("sums up what is new for the home screen card", () => {
    expect(summarize(groups, new Set())).toEqual({ total: 6, unseen: 6, preview: "Story a headline here", picture: "https://img/a.jpg" });
    expect(summarize(groups, new Set(["n:a", "n:b", "n:c"]))).toMatchObject({ unseen: 3, preview: "IPO 1" });
    expect(summarize(buildGroups({ topic: null, industryNews: [], sectorIpos: [], otherIpos: [], smeNews: [], now }), new Set())).toEqual({ total: 0, unseen: 0, preview: null, picture: null });
  });
  it("keeps the story short", () => {
    const many = Array.from({ length: 20 }, (_, i) => news(String(i), 1));
    const big = buildGroups({ topic: "textile", industryNews: many, sectorIpos: Array.from({ length: 9 }, (_, i) => ipo(String(i))), otherIpos: [], smeNews: many.map((n) => ({ ...n, id: "s" + n.id, title: "Other " + n.title })), now });
    expect(big.map((g) => g.stories.length)).toEqual([6, 4, 3, 1]);
  });
});

describe("text", () => {
  const short = (d: string | null) => d ?? "TBA";
  it("describes an IPO's dates and price", () => {
    expect(ipoLine(ipo("1", { status: "open" }), short)).toBe("Open till 2026-12-16 · ₹90-95");
    expect(ipoLine(ipo("1"), short)).toBe("Opens 2026-12-12 · ₹90-95");
    expect(ipoLine(ipo("1", { dates_tba: true, price_band: null }), short)).toBe("Dates to be announced");
  });
  it("tells the team which story a message is about", () => {
    expect(replyPayload({ kind: "news", id: "n:1", newsId: "1", title: "T", summary: null, source: "S", imageUrl: null, publishedAt: "", url: "https://x", video: false })).toEqual({ Tool: "Stories", Story: "T", Link: "https://x" });
    expect(replyPayload({ kind: "ipo", id: "i:1", ipo: ipo("1"), own: true })).toEqual({ Tool: "Stories", IPO: "IPO 1", Slug: "ipo-1" });
  });
});
