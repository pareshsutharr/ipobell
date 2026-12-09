import { describe, expect, it } from "@jest/globals";

import { columnsFor, driveDownloadUrl, kindOfBytes, monthOfCell, numberOfCell, readMonths, templateRows } from "@/features/business/importData";
import { KPI_SETS } from "@/features/business/kpi";
import { readSheets } from "@/features/business/sheetRead";

const today = new Date(2026, 11, 2);
const text = (s: string) => new Uint8Array(Buffer.from(s, "utf8"));

describe("figures from a file", () => {
  it("has a template for every industry that reads back to the same columns", () => {
    for (const industry of Object.keys(KPI_SETS)) {
      const { data, guide } = templateRows(industry, today);
      expect(data[0]).toHaveLength(KPI_SETS[industry].inputs.length + 1);
      expect(data).toHaveLength(7);
      expect(guide.length).toBeGreaterThan(columnsFor(industry).length);
      const filled = [data[0], [data[6][0], ...KPI_SETS[industry].inputs.map(() => 5)]];
      const result = readMonths(industry, [{ name: "Data", rows: filled }], today);
      expect(Object.keys(result.months)).toEqual(["2026-11"]);
      expect(result.ignored).toEqual([]);
      expect(Object.keys(result.months["2026-11"])).toHaveLength(KPI_SETS[industry].inputs.length);
    }
  });

  it("reads a real CSV, leaving out bad rows with a reason", () => {
    const csv = "Month,Total rooms (number),Occupied rooms (daily average) (number),Revenue this month (₹ lakh),Notes\nOct 2026,60,40,\"1,250.5\",x\nNov 2026,60,70,10,\nSep 2026,60,abc,10,\nJan 2027,60,10,10,\nAug 2026,,,,\n";
    const result = readMonths("hotels", readSheets(text(csv), "csv"), today);
    expect(result.months["2026-10"]).toMatchObject({ totalRooms: 60, occupiedRooms: 40, revenue: 1250.5 });
    expect(Object.keys(result.months)).toEqual(["2026-10"]);
    expect(result.problems).toHaveLength(3);
    expect(result.ignored).toEqual(["Notes"]);
  });

  it("refuses a sheet that is not in the format", () => {
    expect(() => readMonths("retail", [{ name: "Sheet1", rows: [["Date", "Amount"], ["x", 1]] }], today)).toThrow(/template/);
  });

  it("understands months and amounts as people type them", () => {
    for (const cell of ["Nov 2026", "november-26", "2026-11", "11/2026", new Date(Date.UTC(2026, 10, 1))]) expect(monthOfCell(cell)).toBe("2026-11");
    for (const cell of ["13/2026", "Total", 5, null]) expect(monthOfCell(cell)).toBeNull();
    expect(numberOfCell("₹ 12,50,000")).toBe(1250000);
    expect(numberOfCell("")).toBeNull();
    expect(numberOfCell("ten")).toBeNaN();
  });

  it("accepts only Google share links and spots a sign-in page", () => {
    const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz_0123";
    expect(driveDownloadUrl(`https://docs.google.com/spreadsheets/d/${id}/edit?usp=sharing`)).toBe(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`);
    expect(driveDownloadUrl(`https://drive.google.com/file/d/${id}/view`)).toBe(`https://drive.google.com/uc?export=download&id=${id}`);
    for (const bad of ["https://example.com/a.xlsx", `http://docs.google.com/spreadsheets/d/${id}`, `https://docs.google.com.evil.com/spreadsheets/d/${id}`, ""]) expect(driveDownloadUrl(bad)).toBeNull();
    expect(kindOfBytes(text("<!DOCTYPE html>"))).toBeNull();
    expect(kindOfBytes(text("Month,Sales"))).toBe("csv");
    expect(kindOfBytes(new Uint8Array([0x50, 0x4b, 3, 4]))).toBe("xlsx");
  });
});
