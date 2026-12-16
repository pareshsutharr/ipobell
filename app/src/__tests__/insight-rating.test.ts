/// <reference types="node" />
// The team's 1 to 5 star rating: what counts as a rating, who sees it, and that the app, the admin panel and the
// database agree.
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";

import { parseRating, RATING_MAX, RATING_TITLE, ratingMeta, ratingScore, ratingSpoken, ratingVisible, starFill, type Rating } from "@/features/insights/rating";

const ROOT = join(__dirname, "..", "..", "..");
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), "utf8");
const ALL: Rating[] = [1, 2, 3, 4, 5];

describe("star rating", () => {
  it("accepts only whole numbers from 1 to 5", () => {
    for (const r of ALL) expect(parseRating(r)).toBe(r);
    for (const bad of [0, 6, -1, 4.5, NaN, Infinity, "4", "", null, undefined, true, {}, [5]]) expect(parseRating(bad)).toBeNull();
  });

  it("fills as many stars as the rating", () => {
    expect(starFill(1)).toEqual([true, false, false, false, false]);
    expect(starFill(3)).toEqual([true, true, true, false, false]);
    expect(starFill(5)).toEqual([true, true, true, true, true]);
    for (const r of ALL) expect(starFill(r)).toHaveLength(RATING_MAX);
  });

  it("writes the score and the spoken form", () => {
    expect(ratingScore(4)).toBe("4 / 5");
    expect(ratingSpoken(4)).toBe("Be IPO Ready rating: 4 out of 5 stars, strong");
  });

  it("gives every rating its own label and colours", () => {
    const labels = ALL.map((r) => ratingMeta(r).label);
    expect(new Set(labels).size).toBe(5);
    expect(new Set(ALL.map((r) => ratingMeta(r).solid)).size).toBe(5);
    for (const r of ALL) for (const c of [ratingMeta(r).solid, ratingMeta(r).deep, ratingMeta(r).ink, ratingMeta(r).bright]) expect(c).toMatch(/^#[0-9A-F]{6}$/);
  });

  it("white text is readable on every box colour (contrast at least 4.5)", () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const r of ALL) {
      expect(1.05 / (lum(ratingMeta(r).solid) + 0.05)).toBeGreaterThanOrEqual(4.5);
      expect(1.05 / (lum(ratingMeta(r).deep) + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("never uses words that tell someone what to do with their money", () => {
    const words = /\b(buy|sell|subscribe|avoid|apply|invest|recommend|must|should|guaranteed?|safe|profit)\b/i;
    for (const r of ALL) expect(ratingMeta(r).label).not.toMatch(words);
    expect(RATING_TITLE).not.toMatch(words);
  });

  it("shows the rating to business owners always, to investors only when the team allowed it", () => {
    expect(ratingVisible(4, true, false)).toBe(4);
    expect(ratingVisible(4, true, undefined)).toBe(4);
    expect(ratingVisible(4, false, true)).toBe(4);
    expect(ratingVisible(4, false, false)).toBeNull();
    expect(ratingVisible(4, false, undefined)).toBeNull(); // an older server that does not send the flag
    expect(ratingVisible(4, false, "true")).toBeNull();
    expect(ratingVisible(null, true, true)).toBeNull();
    expect(ratingVisible(undefined, true, true)).toBeNull(); // an older server without the column
    expect(ratingVisible(9, true, true)).toBeNull();
  });

  it("the full box always carries the opinion disclaimer", () => {
    const box = read("app", "src", "features", "insights", "components", "RatingBox.tsx");
    expect(box).toContain("{houseViewDisclaimer(t)}");
  });

  it("the admin panel uses the same labels and colours", () => {
    const admin = read("admin", "src", "lib", "insight-rating.ts");
    for (const r of ALL) expect(admin).toContain(`${r}: { label: "${ratingMeta(r).label}", color: "${ratingMeta(r).solid}" }`);
  });

  it("the database allows the same range and sends the rating with the list markers", () => {
    const sql = read("supabase", "migrations", "20261117000100_insight_rating.sql");
    expect(sql).toContain("check (rating is null or rating between 1 and 5)");
    expect(sql).toMatch(/select i\.ipo_id, i\.verdict, i\.headline, i\.hero_image_url, i\.published_at, i\.rating, i\.show_to_investors/);
    expect(sql).toContain("where i.status = 'published'");
    expect(sql).toContain("security_invoker = true");
  });
});
