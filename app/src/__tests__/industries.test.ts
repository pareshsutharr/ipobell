import { describe, expect, it } from "@jest/globals";

import { industryOf, KPI_INDUSTRIES, parseSelection, suggestedIndustry } from "@/features/business/industries";

describe("industry selection", () => {
  it("offers the five industries, each with categories and no repeats", () => {
    expect(KPI_INDUSTRIES.map((i) => i.value)).toEqual(["healthcare", "hotels", "manufacturing", "retail", "it"]);
    for (const i of KPI_INDUSTRIES) {
      expect(i.categories.length).toBeGreaterThan(1);
      expect(new Set(i.categories).size).toBe(i.categories.length);
    }
  });

  it("keeps a saved choice only when the category belongs to the industry", () => {
    expect(parseSelection({ industry: "hotels", category: "Resort" })).toEqual({ industry: "hotels", category: "Resort" });
    for (const bad of [null, "x", {}, { industry: "hotels" }, { industry: "hotels", category: "IT services" }, { industry: "mining", category: "Resort" }]) expect(parseSelection(bad)).toBeNull();
  });

  it("suggests an industry from the sign-up sector, and nothing when the sector does not say", () => {
    expect(suggestedIndustry("Manufacturing / Engineering")).toBe("manufacturing");
    expect(suggestedIndustry("Pharma / Healthcare")).toBe("healthcare");
    for (const s of ["Other", "Renewable Energy", "", undefined]) expect(suggestedIndustry(s)).toBeNull();
    expect(industryOf("nope")).toBeNull();
  });
});
