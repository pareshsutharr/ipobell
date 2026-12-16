/// <reference types="node" />
import { describe, expect, it, jest } from "@jest/globals";
import * as fs from "fs";
import * as path from "path";

import { isNotSetUp } from "@/features/news/api";
import { dedupeNews, groupByDay, sanitizeNews, shortAgo, type NewsItem } from "@/features/news/news";
import { DEFAULT_TOPIC, isTopic, NEWS_CHIPS, NEWS_TOPICS, topicForSector } from "@/features/news/topics";
import { SECTOR_PE } from "@/features/business/tools";
import { newsEn } from "@/lib/i18n/areas/news";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(), setItem: jest.fn() }));

const NOW = new Date("2026-11-19T06:00:00Z"); // 11:30 IST
const n = (id: string, title: string, publishedAt: string, source = "Mint", imageUrl: string | null = null): NewsItem => ({ id, title, source, url: `https://news.google.com/${id}`, publishedAt, imageUrl, kind: "article", summary: null });

describe("what is read from the server", () => {
  it("keeps a headline with an https link, a publisher and a time", () => {
    expect(sanitizeNews([{ id: 7, title: " Acme IPO opens ", source: "Mint", url: "https://news.google.com/a", published_at: "2026-11-19T05:00:00Z" }])).toEqual([{ id: "7", title: "Acme IPO opens", source: "Mint", url: "https://news.google.com/a", publishedAt: "2026-11-19T05:00:00Z", imageUrl: null, kind: "article", summary: null }]);
  });

  it("drops anything it could not open safely or show properly", () => {
    const base = { id: 1, title: "Acme IPO opens", source: "Mint", url: "https://x.test/a", published_at: "2026-11-19T05:00:00Z" };
    for (const bad of [null, "x", { ...base, url: "http://x.test/a" }, { ...base, url: "javascript:alert(1)" }, { ...base, url: "https://x.test/a b" }, { ...base, title: "  " }, { ...base, source: "" }, { ...base, published_at: "soon" }, { ...base, title: 5 }]) {
      expect(sanitizeNews([bad])).toEqual([]);
    }
    expect(sanitizeNews(null)).toEqual([]);
    expect(sanitizeNews({})).toEqual([]);
  });
});

describe("pictures and videos", () => {
  const base = { id: 1, title: "Acme IPO opens", source: "Mint", url: "https://x.test/a", published_at: "2026-11-19T05:00:00Z" };

  it("keeps the publisher's summary when there is a real one", () => {
    const long = "Acme Tools will open its Rs 500 crore public issue on Monday. The price band is Rs 95 to 100.";
    expect(sanitizeNews([{ ...base, summary: `  ${long} ` }])[0].summary).toBe(long);
    for (const bad of ["too short", "", null, 7]) expect(sanitizeNews([{ ...base, summary: bad }])[0].summary).toBeNull();
    expect(sanitizeNews([{ ...base, summary: "x".repeat(900) }])[0].summary).toHaveLength(520);
  });

  it("keeps a picture only if it is a plain https address", () => {
    expect(sanitizeNews([{ ...base, image_url: "https://img.x.test/a.jpg" }])[0].imageUrl).toBe("https://img.x.test/a.jpg");
    for (const bad of ["http://img.x.test/a.jpg", "javascript:alert(1)", "https://img.x.test/a b.jpg", "", null, 5]) expect(sanitizeNews([{ ...base, image_url: bad }])[0].imageUrl).toBeNull();
  });

  it("knows a video from an article, and treats anything unknown as an article", () => {
    expect(sanitizeNews([{ ...base, kind: "video" }])[0].kind).toBe("video");
    expect(sanitizeNews([{ ...base, kind: "podcast" }])[0].kind).toBe("article");
    expect(sanitizeNews([base])[0].kind).toBe("article");
  });

  it("when the same story appears twice, shows the copy that has a picture, in the newest one's place", () => {
    const items = [n("google", "Acme IPO opens on Monday", "2026-11-19T05:00:00Z", "Mint"), n("other", "Beta files DRHP", "2026-11-19T04:30:00Z"), n("paper", "Acme IPO opens on Monday", "2026-11-19T04:00:00Z", "Mint", "https://img.x.test/a.jpg")];
    const out = dedupeNews(items);
    expect(out.map((i) => i.id)).toEqual(["paper", "other"]);
    expect(out[0]).toMatchObject({ imageUrl: "https://img.x.test/a.jpg", publishedAt: "2026-11-19T05:00:00Z" });
    const both = dedupeNews([n("a", "Same story here", "2026-11-19T05:00:00Z", "A", "https://img.x.test/1.jpg"), n("b", "Same story here", "2026-11-19T04:00:00Z", "B", "https://img.x.test/2.jpg")]);
    expect(both.map((i) => i.id)).toEqual(["a"]); // the first is kept when it already has a picture
  });

  it("offers Videos as the second chip, and it is not one of the search topics the server reads", () => {
    expect(NEWS_CHIPS.map((t) => t.key).slice(0, 3)).toEqual(["ipo", "videos", "sme"]);
    expect(NEWS_CHIPS).toHaveLength(NEWS_TOPICS.length + 1);
    expect(NEWS_TOPICS.some((t) => t.key === "videos")).toBe(false);
    expect(isTopic("videos")).toBe(true);
  });
});

describe("what is shown", () => {
  it("shows a story once when several publishers carry the same headline", () => {
    const items = [n("1", "Subscribe for Acme Ltd IPO; Brokerage", "2026-11-19T05:00:00Z", "Moneycontrol"), n("2", "Subscribe for Acme Ltd IPO: brokerage", "2026-11-19T04:59:00Z", "TradingView"), n("3", "Acme IPO day 2 status", "2026-11-19T04:00:00Z")];
    expect(dedupeNews(items).map((i) => i.id)).toEqual(["1", "3"]);
    expect(dedupeNews([])).toEqual([]);
  });

  it("groups by the day in India, newest first", () => {
    const days = groupByDay([n("old", "A IPO", "2026-11-16T10:00:00Z"), n("today-early", "B IPO", "2026-11-18T19:00:00Z"), n("today", "C IPO", "2026-11-19T05:00:00Z"), n("yesterday", "D IPO", "2026-11-18T10:00:00Z")], NOW);
    expect(days.map((d) => d.heading)).toEqual(["Today", "Yesterday", "16 Nov 2026"]);
    expect(days[0].items.map((i) => i.id)).toEqual(["today", "today-early"]); // 19:00 UTC on the 18th is 00:30 on the 19th in India
    expect(days[1].items.map((i) => i.id)).toEqual(["yesterday"]);
    expect(groupByDay([], NOW)).toEqual([]);
  });

  it("writes a short age", () => {
    expect(shortAgo("2026-11-19T05:59:50Z", NOW)).toBe("just now");
    expect(shortAgo("2026-11-19T05:15:00Z", NOW)).toBe("45 min ago");
    expect(shortAgo("2026-11-19T03:00:00Z", NOW)).toBe("3 h ago");
    expect(shortAgo("2026-11-17T06:00:00Z", NOW)).toBe("2 d ago");
    expect(shortAgo("2026-11-19T07:00:00Z", NOW)).toBe("just now"); // a clock that is a little ahead never shows a negative age
  });
});

describe("topics", () => {
  it("has all IPO news first and unique keys", () => {
    expect(NEWS_TOPICS[0].key).toBe(DEFAULT_TOPIC);
    expect(new Set(NEWS_TOPICS.map((t) => t.key)).size).toBe(NEWS_TOPICS.length);
    expect(isTopic("pharma")).toBe(true);
    expect(isTopic("nope")).toBe(false);
    expect(isTopic(undefined)).toBe(false);
  });

  it("is the same list the server reads feeds for", () => {
    const server = fs.readFileSync(path.join(__dirname, "..", "..", "..", "supabase", "functions", "_shared", "news.ts"), "utf8");
    const pairs = [...server.matchAll(/\{ key: "([a-z]+)", label: "([^"]+)", query:/g)].map((m) => ({ key: m[1], label: m[2] }));
    expect(pairs).toEqual(NEWS_TOPICS.map((t) => ({ key: t.key, label: t.label })));
  });

  it("finds the topic for every sector a business owner can choose, except Other", () => {
    for (const s of SECTOR_PE.map((x) => x.sector)) {
      if (/^other/i.test(s)) expect(topicForSector(s)).toBeNull();
      else expect(topicForSector(s)).not.toBeNull();
    }
    expect(topicForSector("Pharma / Healthcare")).toBe("pharma");
    expect(topicForSector(" pharma / healthcare ")).toBe("pharma");
    expect(topicForSector(null)).toBeNull();
    expect(topicForSector("Space mining")).toBeNull();
  });
});

describe("wiring and wording", () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
  const screen = read("features", "news", "NewsView.tsx");

  it("is a bottom tab, and also opens from Get Listed on the owner's sector", () => {
    const tabs = read("app", "(tabs)", "_layout.tsx");
    const order = (name: string) => [...(new RegExp(`${name} = \\[([^\\]]*)\\]`).exec(tabs)?.[1] ?? "").matchAll(/\(([a-z]+)\)/g)].map((m) => m[1]);
    // an investor: IPOs first, News second, no My Business button
    expect(order("INVESTOR_ORDER")).toEqual(["home", "news", "watchlist", "allotment", "business", "mybusiness", "profile"]);
    // a business owner: their business first, no Allotment button
    expect(order("BUSINESS_ORDER")).toEqual(["mybusiness", "business", "home", "news", "watchlist", "allotment", "profile"]);
    // the watchlist never has a button; the other two are hidden for one side each, so five buttons show
    expect(tabs).toMatch(/name="\(watchlist\)"[\s\S]{0,200}href: null/);
    expect(tabs).toContain("...(business ? {} : { href: null })");
    // Allotment: only the button is hidden for an owner (href: null would also break links into the shared pages)
    expect(tabs).toContain('...(business ? { tabBarButton: () => null, tabBarItemStyle: { display: "none" } } : {})');
    expect([...tabs.matchAll(/tabBarIcon:/g)]).toHaveLength(6);
    expect(tabs).toContain('title: t("tabs.news")');
    expect(read("app", "(tabs)", "(news)", "headlines.tsx")).toContain("<NewsView asTab />");
    expect(read("app", "(tabs)", "(business)", "business.tsx")).toContain('pathname: "/news"');
    expect(read("app", "(tabs)", "(home,watchlist,allotment,profile,business)", "news.tsx")).toContain("<NewsView askedTopic=");
  });

  it("the tab starts on the headlines, never on a story page with no story chosen", () => {
    const layout = read("app", "(tabs)", "(news)", "_layout.tsx");
    expect(layout).toContain('anchor: "headlines"');
    expect(layout.indexOf('<Stack.Screen name="headlines" />')).toBeLessThan(layout.indexOf('<Stack.Screen name="story" />'));
  });

  it("has no back button as a tab, and has one as a page", () => {
    expect(screen).toContain("noBack={asTab}");
  });

  it("the watchlist opens from an icon at the top of the IPO list and has its own back button", () => {
    const home = read("app", "(tabs)", "(home)", "index.tsx");
    expect(home).toContain('<IconButton icon="bookmark-outline" color={colors.headerText} accessibilityLabel={t("ipoList.home.openWatchlist")} onPress={() => router.push("/watchlist")} />');
    expect(home.indexOf('accessibilityLabel={t("ipoList.home.search")}')).toBeLessThan(home.indexOf('accessibilityLabel={t("ipoList.home.openWatchlist")}'));
    expect(home.indexOf('accessibilityLabel={t("ipoList.home.openWatchlist")}')).toBeLessThan(home.indexOf('icon="notifications-outline"'));
    // a page in the shared screens, so it opens on top of the tab the person is in
    const list = read("app", "(tabs)", "(home,watchlist,allotment,profile,business)", "watchlist.tsx");
    expect(fs.existsSync(path.join(__dirname, "..", "app", "(tabs)", "(watchlist)"))).toBe(false);
    expect(list).toContain('accessibilityLabel={t("shell.common.goBack")}');
    expect(read("app", "(tabs)", "_layout.tsx")).toContain('backBehavior="history"'); // back returns to where the person came from
    expect(read("app", "(tabs)", "(profile)", "profile.tsx")).toContain('router.navigate("/watchlist")');
  });

  it("is not offered twice on the IPO list now that it is a tab", () => {
    expect(read("app", "(tabs)", "(home)", "index.tsx")).not.toContain('router.push("/news")');
  });

  it("a headline opens a story page inside the app; the publisher's page is one tap further, also inside the app", () => {
    expect(screen).toContain('router.push({ pathname: asTab ? "/story" : "/news-story", params: { id: item.id } })');
    expect(screen).not.toContain("openExternal");
    const story = read("features", "news", "NewsStory.tsx");
    expect(story).toContain('openInApp(item.url, video ? "news_video" : "news"');
    expect(story).toContain('t("news.story.footerArticle")');
    expect(story).toContain('t("news.story.footerVideo")');
    for (const k of ["news.story.footerArticle", "news.story.footerVideo"] as const) {
      expect(newsEn[k]).toContain("belongs to its publisher");
      expect(newsEn[k]).toContain("nothing here is a recommendation to apply for or avoid any IPO");
    }
    for (const f of [["app", "(tabs)", "(news)", "story.tsx"], ["app", "(tabs)", "(home,watchlist,allotment,profile,business)", "news-story.tsx"]]) expect(read(...f)).toContain("<NewsStory id=");
    expect(screen).toContain('t("news.view.footer")');
    expect(newsEn["news.view.footer"]).toContain("collected automatically from publishers’ feeds, Google News and YouTube");
    expect(newsEn["news.view.footer"]).toContain("does not write, check or endorse them");
    const browser = read("lib", "browser.ts");
    expect(browser).toContain("WebBrowser.openBrowserAsync(url");
    expect(browser).toContain('if (!/^https:\\/\\//i.test(url)) return;'); // only https pages are opened
    expect(newsEn["news.view.footer"]).toContain("nothing here is a recommendation to apply for or avoid any IPO");
  });

  it("asks the server only for the columns it shows, never hidden rows by another route", () => {
    const api = read("features", "news", "api.ts");
    expect(api).toContain('.select("id, title, source, url, published_at, image_url, kind")');
    expect(api).not.toContain("hidden");
  });

  it("knows when the table is not there yet", () => {
    expect(isNotSetUp({ code: "PGRST205", message: "Could not find the table 'public.news_items' in the schema cache" })).toBe(true);
    expect(isNotSetUp({ code: "42P01" })).toBe(true);
    expect(isNotSetUp({ message: "Network request failed" })).toBe(false);
    expect(isNotSetUp(null)).toBe(false);
  });
});
