import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { parseRating, RATING_META, RATINGS } from "../src/lib/insight-rating.ts";

test("only whole numbers from 1 to 5 are ratings", () => {
  for (const n of RATINGS) assert.equal(parseRating(n), n);
  for (const bad of [0, 6, 2.5, "3", null, undefined, NaN]) assert.equal(parseRating(bad), null);
});

test("every rating has a label and a colour, and no advice wording", () => {
  assert.deepEqual([...RATINGS], [1, 2, 3, 4, 5]);
  for (const n of RATINGS) {
    assert.match(RATING_META[n].color, /^#[0-9A-F]{6}$/);
    assert.doesNotMatch(RATING_META[n].label, /\b(buy|sell|subscribe|avoid|apply|invest|recommend)\b/i);
  }
  assert.equal(new Set(RATINGS.map((n) => RATING_META[n].label)).size, 5);
});

test("the editor sends the rating column only when a rating is involved", () => {
  const src = readFileSync(new URL("../src/components/insight/InsightEditor.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("...(rating !== null || (initial?.rating ?? null) !== null ? { rating } : {})"));
  assert.ok(src.includes('set("rating", draft.rating === n ? null : n)'));
});

test("the AI draft never sets a rating", () => {
  const route = readFileSync(new URL("../src/app/api/insights/generate/route.ts", import.meta.url), "utf8");
  assert.doesNotMatch(route, /\brating\b/);
  const editor = readFileSync(new URL("../src/components/insight/InsightEditor.tsx", import.meta.url), "utf8");
  const keys = editor.match(/const AI_KEYS = \[([^\]]+)\]/)?.[1] ?? "";
  assert.ok(keys.length > 0 && !keys.includes("rating"));
});
