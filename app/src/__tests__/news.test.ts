/// <reference types="node" />
import { describe, expect, it, jest } from "@jest/globals";
import * as fs from "fs";
import * as path from "path";

import { isNotSetUp } from "@/features/news/api";
import { dedupeNews, groupByDay, sanitizeNews, shortAgo, type NewsItem } from "@/features/news/news";
import { DEFAULT_TOPIC, isTopic, NEWS_TOPICS, topicForSector } from "@/features/news/topics";
import { SECTOR_PE } from "@/features/business/tools";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(), setItem: jest.fn() }));

const NOW = new Date("2026-11-19T06:00:00Z"); // 11:30 IST
const n = (id: string, title: string, publishedAt: string, source = "Mint"): NewsItem => ({ id, title, source, url: `https://news.google.com/${id}`, publishedAt });

describe("what is read from the server", () => {
  it("keeps a headline with an https link, a publisher and a time", () => {
    expect(sanitizeNews([{ id: 7, title: " Acme IPO opens ", source: "Mint", url: "https://news.google.com/a", published_at: "2026-11-19T05:00:00Z" }])).toEqual([{ id: "7", title: "Acme IPO opens", source: "Mint", url: "https://news.google.com/a", publishedAt: "2026-11-19T05:00:00Z" }]);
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

  it("is a bottom tab, second after IPOs, and also opens from Get Listed on the owner's sector", () => {
    const tabs = read("app", "(tabs)", "_layout.tsx");
    const order = [...tabs.matchAll(/name="\(([a-z]+)\)"/g)].map((m) => m[1]);
    expect(order).toEqual(["home", "news", "watchlist", "allotment", "business", "profile"]);
    expect(tabs).toContain('title: t("tabs.news")');
    expect(read("app", "(tabs)", "(news)", "headlines.tsx")).toContain("<NewsView asTab />");
    expect(read("app", "(tabs)", "(business)", "business.tsx")).toContain('pathname: "/news"');
    expect(read("app", "(tabs)", "(home,watchlist,allotment,profile,business)", "news.tsx")).toContain("<NewsView askedTopic=");
  });

  it("has no back button as a tab, and has one as a page", () => {
    expect(screen).toContain("noBack={asTab}");
  });

  it("is not offered twice on the IPO list now that it is a tab", () => {
    expect(read("app", "(tabs)", "(home)", "index.tsx")).not.toContain('router.push("/news")');
  });

  it("opens the publisher's page and says where the headlines come from", () => {
    expect(screen).toContain('openExternal(item.url, "news")');
    expect(screen).toContain("collected automatically from Google News");
    expect(screen).toContain("does not write, check or endorse these articles");
    expect(screen).toContain("nothing here is a recommendation to apply for or avoid any IPO");
  });

  it("asks the server only for the columns it shows, never hidden rows by another route", () => {
    const api = read("features", "news", "api.ts");
    expect(api).toContain('.select("id, title, source, url, published_at")');
    expect(api).not.toContain("hidden");
  });

  it("knows when the table is not there yet", () => {
    expect(isNotSetUp({ code: "PGRST205", message: "Could not find the table 'public.news_items' in the schema cache" })).toBe(true);
    expect(isNotSetUp({ code: "42P01" })).toBe(true);
    expect(isNotSetUp({ message: "Network request failed" })).toBe(false);
    expect(isNotSetUp(null)).toBe(false);
  });
});
