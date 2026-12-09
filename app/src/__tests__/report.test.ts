import { describe, expect, it } from "@jest/globals";

import { TEMPORARY_BENCHMARKS } from "@/features/business/benchmarkSeed";
import { exampleMonths, KPI_SETS } from "@/features/business/kpi";
import { reportFileName, reportHtml, safeLogo, type ReportInput } from "@/features/business/reportHtml";

const input = (industry: string, over: Partial<ReportInput> = {}): ReportInput => ({
  industry,
  industryLabel: "Industry",
  category: "Category",
  company: "Sea View",
  logo: null,
  months: exampleMonths(industry, "2026-11"),
  month: "2026-11",
  targets: {},
  benchmarks: TEMPORARY_BENCHMARKS.filter((b) => b.industry === industry),
  made: "2 Dec 2026",
  ...over,
});

describe("PDF report", () => {
  it("holds every measure, the money and the notes, for every industry, with nothing unfilled", () => {
    for (const [industry, set] of Object.entries(KPI_SETS)) {
      const html = reportHtml(input(industry));
      for (const k of set.kpis) expect(html).toContain(k.label);
      for (const part of ["Key measures", "Last six months", "Yearly picture", "November 2026", "not audited"]) expect(html).toContain(part);
      expect(html).not.toMatch(/undefined|NaN|\[object/);
    }
  });

  it("escapes what the owner typed and takes only a data image as logo", () => {
    const html = reportHtml(input("hotels", { company: '<script>x</script> & "Co"', category: "<b>", logo: "https://evil.example/a.png" }));
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("evil.example");
    expect(safeLogo("data:image/png;base64,AAAA")).toBeTruthy();
    expect(safeLogo('data:image/png;base64,AA" onerror="x')).toBeNull();
    expect(safeLogo("data:image/svg+xml;base64,AAAA")).toBeNull();
  });

  it("names the file after the company and month", () => {
    expect(reportFileName("Sea View / Resort!", "2026-11")).toBe("Sea-View-Resort-Nov-2026.pdf");
    expect(reportFileName("   ", "2026-11")).toBe("Business-Nov-2026.pdf");
  });
});
