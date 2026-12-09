import { describe, expect, it } from "@jest/globals";

import { activeCompany, cleanName, dataKey, listCompanies, MAIN_ID, parseCompanies } from "@/features/business/companies";

const hotel = { industry: "hotels", category: "Resort" };

describe("several companies", () => {
  it("keeps the first company's figures where they already were, and others apart", () => {
    expect(dataKey("k", "u", MAIN_ID, "hotels")).toBe("k:u:hotels");
    expect(dataKey("k", "u", "c1", "hotels")).toBe("k:u:c1:hotels");
  });

  it("drops malformed and repeated companies", () => {
    const list = parseCompanies([{ id: "c1", name: "  Sea   View ", selection: hotel }, { id: "c1", name: "Again" }, { id: "main", name: "x" }, { id: "c2", name: "" }, { id: "c3", name: "No industry", selection: { industry: "x" } }, null]);
    expect(list).toEqual([{ id: "c1", name: "Sea View", selection: hotel }, { id: "c3", name: "No industry", selection: null }]);
    expect(parseCompanies("x")).toEqual([]);
    expect(cleanName(5)).toBe("");
  });

  it("lists the first company while it has an industry or stands alone", () => {
    const other = { id: "c1", name: "B", selection: hotel };
    expect(listCompanies("", null, []).map((c) => c.name)).toEqual(["My company"]);
    expect(listCompanies("Acme", hotel, [other]).map((c) => c.id)).toEqual([MAIN_ID, "c1"]);
    expect(listCompanies("Acme", null, [other]).map((c) => c.id)).toEqual(["c1"]); // its dashboard was deleted
    expect(activeCompany([other], "gone")).toBe(other);
  });
});
