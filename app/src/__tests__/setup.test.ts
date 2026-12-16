import { describe, expect, it, jest } from "@jest/globals";

jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) }));

import { parseSelection } from "@/features/business/industries";
import { firstName, indiaDay, shouldShowBrief } from "@/features/onboarding/brief";
import { ALERTS, cleanAnswers, defaultAlerts, SECTORS } from "@/features/onboarding/questions";
import { alertsOf, buildSetupPlan, kpiForSector, kpiNames } from "@/features/onboarding/setup";

describe("the AI setup plan", () => {
  it("builds an owner's dashboard, news and alerts around their industry", () => {
    const plan = buildSetupPlan("business", cleanAnswers("business", { sector: "Pharma / Healthcare", follow: ["Chemicals / Specialty"], alerts: { allotment: false } }));
    expect(plan.sectors).toEqual(["Pharma / Healthcare", "Chemicals / Specialty"]);
    expect(plan.newsTopics).toEqual(["pharma", "chemicals", "sme"]);
    expect(plan.kpi).toEqual({ industry: "healthcare", category: "Multi-speciality hospital" });
    expect(plan.prefs.filter_sectors).toEqual(["Pharma / Healthcare", "Chemicals / Specialty"]);
    expect(plan.prefs).toMatchObject({ new_ipo: true, opens_today: true, closes_today: true, closing_soon: true, listing: true, allotment: false, refund_demat: false });
    expect(plan.newsNotify).toBe(true);
    expect(plan.alertsOn).toBe(4);
  });

  it("leaves the filter and the KPI set empty when the industry is 'Other' or not given", () => {
    const plan = buildSetupPlan("business", cleanAnswers("business", { sector: "Other" }));
    expect(plan.sectors).toEqual([]);
    expect(plan.prefs.filter_sectors).toBeNull();
    expect(plan.kpi).toBeNull();
    expect(plan.newsTopics).toEqual(["sme"]);
  });

  it("never filters an investor's alerts by sector, and gives them the general feed when nothing is chosen", () => {
    const plan = buildSetupPlan("investor", cleanAnswers("investor", { experience: "new" }));
    expect("filter_sectors" in plan.prefs).toBe(false);
    expect(plan.newsTopics).toEqual(["ipo"]);
    expect(plan.kpi).toBeNull();
    expect(buildSetupPlan("investor", cleanAnswers("investor", { follow: ["Renewable Energy"] })).newsTopics).toEqual(["energy"]);
  });

  it("turns everything off when the person switched everything off", () => {
    const off = Object.fromEntries(ALERTS.map((a) => [a.key, false]));
    const plan = buildSetupPlan("investor", cleanAnswers("investor", { alerts: off }));
    expect(plan.alertsOn).toBe(0);
    expect(plan.newsNotify).toBe(false);
    expect(Object.values(plan.prefs).every((v) => v === false)).toBe(true);
  });

  it("starts an owner with allotment off and an investor with everything on", () => {
    expect(defaultAlerts("business").allotment).toBe(false);
    expect(Object.values(defaultAlerts("investor")).every(Boolean)).toBe(true);
    expect(alertsOf("business", { alerts: { allotment: true } }).allotment).toBe(true);
  });

  it("maps every sector with a KPI set to a real industry and category", () => {
    for (const s of SECTORS) {
      const k = kpiForSector(s.value);
      if (k) {
        expect(parseSelection(k)).toEqual(k);
        expect(kpiNames(k).length).toBeGreaterThanOrEqual(3);
      }
    }
    expect(kpiForSector("Financial Services / NBFC")).toBeNull();
  });
});

describe("the morning brief", () => {
  it("shows once a day in India, unless turned off", () => {
    expect(shouldShowBrief({ lastShown: null, off: false }, "2026-12-16")).toBe(true);
    expect(shouldShowBrief({ lastShown: "2026-12-16", off: false }, "2026-12-16")).toBe(false);
    expect(shouldShowBrief({ lastShown: "2026-12-15", off: true }, "2026-12-16")).toBe(false);
    // 20:00 UTC on the 15th is already the 16th in India
    expect(indiaDay(new Date("2026-12-15T20:00:00Z"))).toBe("2026-12-16");
  });

  it("greets by first name, never as a guest", () => {
    expect(firstName("Rakesh Shah")).toBe("Rakesh");
    expect(firstName("  ")).toBeNull();
    expect(firstName("Guest 4821")).toBeNull();
    expect(firstName(null)).toBeNull();
  });
});
