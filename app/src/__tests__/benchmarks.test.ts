import { describe, expect, it } from "@jest/globals";
import fs from "fs";
import path from "path";

import { benchmarksFor, compare, parseBenchmarks, scaleOf } from "@/features/business/benchmarks";
import { TEMPORARY_BENCHMARKS } from "@/features/business/benchmarkSeed";
import { KPI_SETS } from "@/features/business/kpi";

const root = path.join(__dirname, "..", "..", "..");
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), "utf8");

describe("industry benchmarks", () => {
  it("every temporary figure matches a measure, has a source and says whom it describes", () => {
    const seen = new Set<string>();
    for (const b of TEMPORARY_BENCHMARKS) {
      expect(KPI_SETS[b.industry].kpis.map((k) => k.key)).toContain(b.kpi);
      expect(b.low).toBeLessThanOrEqual(b.high);
      expect(b.sourceUrl).toMatch(/^https:\/\//);
      expect(b.scope).toBeTruthy();
      expect(b.temporary).toBe(true);
      expect(seen.has(`${b.industry}:${b.kpi}`)).toBe(false);
      seen.add(`${b.industry}:${b.kpi}`);
    }
  });

  it("the team's figure replaces the temporary one, and bad rows are dropped", () => {
    const team = parseBenchmarks([
      { industry: "hotels", kpi: "occupancy", low: "55", high: "60", source_name: "Our survey", source_url: "http://x" },
      { industry: "hotels", kpi: "nope", low: 1, high: 2 },
      { industry: "hotels", kpi: "adr", low: 5, high: 1 },
      { industry: "hotels", kpi: "margin", low: null, high: 1 },
    ]);
    expect(team).toEqual([expect.objectContaining({ kpi: "occupancy", low: 55, high: 60, temporary: false, sourceUrl: null })]);
    const all = benchmarksFor("hotels", team, TEMPORARY_BENCHMARKS);
    expect(all.filter((b) => b.kpi === "occupancy")).toHaveLength(1);
    expect(all.find((b) => b.kpi === "adr")?.temporary).toBe(true);
    expect(all.every((b) => b.industry === "hotels")).toBe(true);
  });

  it("says where a figure sits, and which side is welcome for that measure", () => {
    const range = { low: 60, high: 70 };
    expect(compare(80, range, { unit: "percent", better: "up" })).toMatchObject({ position: "above", good: true, range: "60% to 70%" });
    expect(compare(80, range, { unit: "percent", better: "down" }).good).toBe(false);
    expect(compare(65, range, { unit: "percent", better: "up" })).toMatchObject({ good: null, text: "Within the typical range" });
    expect(compare(50, { low: 63.5, high: 63.5 }, { unit: "percent", better: "up" }).text).toBe("Below the benchmark");
    const s = scaleOf(90, 60, 70);
    expect(s.low).toBeGreaterThanOrEqual(0);
    expect(s.value).toBeLessThanOrEqual(1);
    expect(s.low).toBeLessThan(s.high);
  });

  it("the admin panel lists the same measures as the app, and the database the same industries", () => {
    const admin = read("admin", "src", "lib", "benchmarks.ts");
    const sql = read("supabase", "migrations", "20261202000100_kpi_benchmarks.sql");
    for (const [industry, set] of Object.entries(KPI_SETS)) {
      expect(sql).toContain(`'${industry}'`);
      const from = admin.indexOf(`value: "${industry}"`);
      const next = admin.indexOf('value: "', from + 10);
      const block = admin.slice(from, next < 0 ? admin.indexOf("export interface BenchmarkDraft") : next);
      const listed = new Set([...block.matchAll(/m\("([a-zA-Z]+)"/g)].map((m) => m[1]).concat(block.includes("...COMMON") ? ["collectionDays", "staffShare"] : []));
      expect([...listed].sort()).toEqual(set.kpis.map((k) => k.key).sort());
    }
  });
});
