// Which tool a lead is counted under, and that the app, the admin panel and the database agree on it.
/// <reference types="node" />
import { describe, expect, test } from "@jest/globals";
import { readFileSync, readdirSync } from "fs";
import { join } from "path";

import { LEAD_TOOL, leadTool } from "@/features/business/leadTool";

const ROOT = join(__dirname, "..", "..", "..");
const MIGRATIONS = join(ROOT, "supabase", "migrations");
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), "utf8");

/** The newest migration that defines a function or constraint wins, as it does in the database. */
function latestWith(marker: string): string {
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
  const hit = files.filter((f) => readFileSync(join(MIGRATIONS, f), "utf8").includes(marker)).pop();
  if (!hit) throw new Error(`no migration has ${marker}`);
  return readFileSync(join(MIGRATIONS, hit), "utf8");
}

describe("lead tool", () => {
  test("each lead source maps to a tool", () => {
    expect(leadTool("readiness-tool")).toBe("readiness");
    expect(leadTool("balance-sheet-check")).toBe("health_check");
    expect(leadTool("book-call")).toBe("book_call");
    expect(leadTool("business-hub")).toBe("book_call");
  });

  test("a tool that shares a source can name itself", () => {
    expect(leadTool("business-hub", "valuation")).toBe("valuation");
    expect(leadTool("business-hub", "peers")).toBe("peers");
  });

  test("an unknown source falls back to book a call", () => {
    expect(leadTool("something-new")).toBe("book_call");
  });

  test("every lead source the database accepts has a tool", () => {
    const sql = latestWith("business_leads_source_check");
    const list = sql.match(/check \(source in \(([^)]+)\)\)/)?.[1] ?? "";
    const sources = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(sources.length).toBeGreaterThanOrEqual(8);
    expect(Object.keys(LEAD_TOOL).sort()).toEqual([...sources].sort());
  });

  test("the journeys report in the database uses the same names", () => {
    const sql = latestWith("function public.analytics_tool_journeys");
    const pairs = [...sql.matchAll(/when '([a-z-]+)' then '([a-z_]+)'/g)].map((m) => [m[1], m[2]]);
    expect(pairs.length).toBeGreaterThanOrEqual(6);
    for (const [source, tool] of pairs) expect(LEAD_TOOL[source]).toBe(tool);
    expect(pairs.map((p) => p[0])).toContain("balance-sheet-check");
    // sources not listed fall to book_call in the database; they must do the same here
    const listed = new Set(pairs.map((p) => p[0]));
    for (const [source, tool] of Object.entries(LEAD_TOOL)) if (!listed.has(source)) expect(tool).toBe("book_call");
  });

  test("the admin panel can filter by every tool the app tracks", () => {
    const appTools = read("app", "src", "lib", "analytics", "index.ts").match(/export type ToolName = ([^;]+);/)?.[1] ?? "";
    const tracked = [...appTools.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]).sort();
    const adminList = read("admin", "src", "lib", "types.ts").match(/export const ANALYTICS_TOOLS = \[([^\]]+)\]/)?.[1] ?? "";
    const admin = [...adminList.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]).sort();
    expect(tracked.length).toBeGreaterThanOrEqual(9);
    expect(admin).toEqual(tracked);
    const labels = read("admin", "src", "lib", "analytics-format.ts");
    for (const t of tracked) expect(labels).toMatch(new RegExp(`^  ${t}: "`, "m"));
  });

  test("the database tells the valuation and compare leads apart by the Tool name the app sends", () => {
    const sql = latestWith("function public.analytics_tool_journeys");
    const dir = ["app", "src", "app", "(tabs)", "(home,watchlist,allotment,profile,business)", "business"];
    const byName = [...sql.matchAll(/payload ->> 'Tool' = '([^']+)' then '([a-z_]+)'/g)].map((m) => [m[1], m[2]]);
    expect(byName).toEqual([["Valuation range", "valuation"], ["Compare my company", "peers"]]);
    expect(read(...dir, "valuation.tsx")).toContain('payload={{ Tool: "Valuation range"');
    expect(read(...dir, "peers.tsx")).toContain('payload={{ Tool: "Compare my company"');
  });

  test("the valuation and compare tools name themselves on the form", () => {
    const dir = ["app", "src", "app", "(tabs)", "(home,watchlist,allotment,profile,business)", "business"];
    expect(read(...dir, "valuation.tsx")).toMatch(/source="business-hub"\s+tool="valuation"/);
    expect(read(...dir, "peers.tsx")).toMatch(/source="business-hub"\s+tool="peers"/);
  });
});
