// How the owner's figure sits against a typical range. The range comes from the team (admin panel) or, until the
// team publishes one, from a temporary figure taken from a public source. Pure.
import { formatKpi, KPI_SETS, type Kpi } from "@/features/business/kpi";

export interface Benchmark {
  industry: string;
  kpi: string;
  low: number;
  high: number;
  sourceName: string;
  sourceUrl: string | null;
  period: string | null;
  /** Which businesses the figure describes. */
  scope: string | null;
  temporary: boolean;
}

/** Rows from the database; anything that does not fit an industry's measure is dropped. */
export function parseBenchmarks(rows: unknown): Benchmark[] {
  if (!Array.isArray(rows)) return [];
  const out: Benchmark[] = [];
  for (const raw of rows) {
    const r = (raw ?? {}) as Record<string, unknown>;
    const industry = String(r.industry ?? "");
    const kpi = String(r.kpi ?? "");
    const low = Number(r.low);
    const high = Number(r.high);
    if (!KPI_SETS[industry]?.kpis.some((k) => k.key === kpi) || r.low === null || r.high === null || !Number.isFinite(low) || !Number.isFinite(high) || low > high) continue;
    const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
    const url = text(r.source_url);
    out.push({ industry, kpi, low, high, sourceName: text(r.source_name) ?? "Be IPO Ready team", sourceUrl: url && url.startsWith("https://") ? url : null, period: text(r.period), scope: null, temporary: false });
  }
  return out;
}

/** The team's figure for a measure replaces the temporary one. */
export function benchmarksFor(industry: string, team: Benchmark[], temporary: Benchmark[]): Benchmark[] {
  const mine = team.filter((b) => b.industry === industry);
  return [...mine, ...temporary.filter((t) => t.industry === industry && !mine.some((m) => m.kpi === t.kpi))];
}

export interface Comparison {
  position: "below" | "within" | "above";
  /** true = on the welcome side, false = worth a look, null = in the range. */
  good: boolean | null;
  text: string;
  range: string;
}

export function compare(value: number, b: Pick<Benchmark, "low" | "high">, kpi: Pick<Kpi, "unit" | "better">): Comparison {
  const position = value < b.low ? "below" : value > b.high ? "above" : "within";
  const good = position === "within" || !kpi.better ? null : (position === "above") === (kpi.better === "up");
  const range = b.low === b.high ? formatKpi(b.low, kpi.unit) : `${formatKpi(b.low, kpi.unit)} to ${formatKpi(b.high, kpi.unit)}`;
  const single = b.low === b.high;
  const text = position === "within" ? (single ? "Same as the benchmark" : "Within the typical range") : `${position === "below" ? "Below" : "Above"} the ${single ? "benchmark" : "typical range"}`;
  return { position, good, text, range };
}

/** Where to draw the range and the owner's marker, as fractions 0..1 of one scale. */
export function scaleOf(value: number, low: number, high: number): { low: number; high: number; value: number } {
  const lo = Math.min(value, low);
  const hi = Math.max(value, high);
  const pad = (hi - lo) * 0.15 || Math.abs(hi) * 0.15 || 1;
  const at = (v: number) => (v - (lo - pad)) / (hi - lo + 2 * pad);
  return { low: at(low), high: at(high), value: at(value) };
}
