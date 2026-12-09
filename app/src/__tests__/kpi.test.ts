import { describe, expect, it } from "@jest/globals";

import { KPI_INDUSTRIES } from "@/features/business/industries";
import { CAPACITY, capacityUse, GROUPS, carriedForward, changeOf, exampleMonths, figuresProblem, moneyOf, QUESTIONS, formatKpi, KPI_SETS, monthKey, monthLabel, parseMonths, shiftMonth, type Figures } from "@/features/business/kpi";

const values = (industry: string, now: Figures, before: Figures | null = null) => Object.fromEntries(KPI_SETS[industry].kpis.map((k) => [k.key, k.value(now, before)]));

describe("business KPIs", () => {
  it("every industry on offer has figures to enter and KPIs", () => {
    for (const i of KPI_INDUSTRIES) {
      expect(KPI_SETS[i.value].inputs.length).toBeGreaterThan(0);
      expect(KPI_SETS[i.value].kpis.length).toBeGreaterThanOrEqual(5);
    }
  });

  it("works out hospital and hotel measures", () => {
    const hospital = values("healthcare", { totalBeds: 100, occupiedBeds: 75, patients: 600, revenue: 150, expenses: 120 }, { patients: 500 });
    expect(hospital).toMatchObject({ occupancy: 75, perBed: 200000, perPatient: 25000, patientGrowth: 20, margin: 20 });
    const hotel = values("hotels", { totalRooms: 50, occupiedRooms: 30, roomPrice: 4000 });
    expect(hotel).toMatchObject({ occupancy: 60, adr: 4000, revpar: 2400, bookingGrowth: null, margin: null });
  });

  it("works out manufacturing, retail and software measures", () => {
    const factory = values("manufacturing", { capacity: 1000, production: 800, rejected: 40, employees: 19, sales: 50, material: 20, otherCosts: 18 });
    expect(factory).toMatchObject({ utilisation: 80, perEmployee: 40, rejection: 5, unitCost: 5000, margin: 24 });
    expect(values("retail", { sales: 20, bills: 1000, customers: 800, inventory: 30, purchases: 15 }, { sales: 16 })).toMatchObject({ billValue: 2000, turnover: 6, grossMargin: 25, salesGrowth: 25, perCustomer: 2500 });
    expect(values("it", { clients: 45, lost: 5, recurring: 12, revenue: 18, expenses: 9 })).toMatchObject({ mrr: 12, retention: 90, perClient: 40000, margin: 50 });
  });

  it("gives nothing rather than a guess when a figure is missing or a divisor is zero", () => {
    expect(values("healthcare", { totalBeds: 0, occupiedBeds: 0, revenue: 10 })).toMatchObject({ occupancy: null, perBed: null, perPatient: null, patientGrowth: null, margin: null });
  });

  it("describes the change and whether it is welcome", () => {
    expect(changeOf(80, 75, { unit: "percent", better: "up" })).toEqual({ text: "+5 points", direction: "up", good: true });
    expect(changeOf(6, 5, { unit: "percent", better: "down" })?.good).toBe(false);
    expect(changeOf(90, 100, { unit: "rupees", better: "up" })).toEqual({ text: "−10%", direction: "down", good: false });
    expect(changeOf(5, 5, { unit: "rupees", better: "up" })).toMatchObject({ direction: "same", good: null });
    expect(changeOf(5, 0, { unit: "rupees", better: "up" })).toBeNull();
    expect(changeOf(null, 5, { unit: "rupees", better: "up" })).toBeNull();
  });

  it("refuses figures that cannot be right", () => {
    expect(figuresProblem("hotels", {})).toBe("Enter at least one figure.");
    expect(figuresProblem("hotels", { totalRooms: 10, occupiedRooms: 11 })).toMatch(/cannot be more than total rooms/);
    expect(figuresProblem("retail", { sales: -1 })).toMatch(/less than zero/);
    expect(figuresProblem("hotels", { totalRooms: 10, occupiedRooms: 10 })).toBeNull();
  });

  it("handles months and carries forward what rarely changes", () => {
    expect(monthKey(new Date(2026, 11, 1))).toBe("2026-12");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(monthLabel("2026-11")).toBe("November 2026");
    const months = parseMonths({ "2026-09": { capacity: 900, production: 1 }, "2026-10": { production: 700 }, bad: { capacity: 1 }, "2026-11": { capacity: "x" } });
    expect(Object.keys(months)).toEqual(["2026-09", "2026-10"]);
    expect(carriedForward("manufacturing", months, "2026-11")).toEqual({ capacity: 900 });
    expect(formatKpi(null, "percent")).toBe("—");
    expect(formatKpi(200000, "rupees")).toBe("₹2,00,000");
  });
});

describe("dashboard questions and example", () => {
  it("has a plain question for every figure", () => {
    for (const [industry, set] of Object.entries(KPI_SETS)) for (const input of set.inputs) expect(QUESTIONS[industry][input.key]).toMatch(/\?$/);
  });

  it("gives six believable example months with every measure filled in", () => {
    for (const i of KPI_INDUSTRIES) {
      const months = exampleMonths(i.value, "2026-11");
      expect(Object.keys(months)).toHaveLength(6);
      for (const f of Object.values(months)) expect(figuresProblem(i.value, f)).toBeNull();
      for (const k of KPI_SETS[i.value].kpis) expect(k.value(months["2026-11"], months["2026-10"])).not.toBeNull();
      expect(moneyOf(i.value, months["2026-11"]).income).toBeGreaterThan(0);
      expect(moneyOf(i.value, months["2026-11"]).cost).toBeGreaterThan(0);
    }
  });
});

describe("beds, rooms and units", () => {
  it("asks the total first, straight before what was used", () => {
    for (const [industry, c] of Object.entries(CAPACITY)) {
      const keys = KPI_SETS[industry].inputs.map((i) => i.key);
      expect(keys.indexOf(c.total)).toBe(0);
      expect(keys.indexOf(c.used)).toBe(1);
    }
  });

  it("counts what is used and what is free", () => {
    expect(capacityUse("healthcare", { totalBeds: 100, occupiedBeds: 74 })).toEqual({ total: 100, used: 74, free: 26, percent: 74 });
    expect(capacityUse("healthcare", { occupiedBeds: 74 })).toBeNull();
    expect(capacityUse("retail", { sales: 1 })).toBeNull();
  });
});

describe("question groups and extra measures", () => {
  it("every figure is asked on exactly one screen, and the optional screen holds only optional figures", () => {
    for (const [industry, set] of Object.entries(KPI_SETS)) {
      const asked = GROUPS[industry].flatMap((g) => g.keys);
      expect([...asked].sort()).toEqual(set.inputs.map((i) => i.key).sort());
      for (const g of GROUPS[industry]) for (const k of g.keys) if (set.inputs.find((i) => i.key === k)?.optional) expect(g.optional).toBe(true);
    }
  });

  it("works out the extra measures, and leaves them empty when not given", () => {
    expect(values("manufacturing", { sales: 100, receivables: 150, staffCost: 12, ordersDue: 50, ordersOnTime: 45 })).toMatchObject({ collectionDays: 45, staffShare: 12, onTime: 90 });
    expect(values("hotels", { revenue: 50, commission: 5 })).toMatchObject({ commissionShare: 10, collectionDays: null });
    expect(values("it", { revenue: 40, employees: 20 })).toMatchObject({ perPerson: 200000 });
  });
});
