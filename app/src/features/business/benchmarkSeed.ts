// Temporary industry figures from public sources (collected 1 Dec 2026), used until the team publishes its own in
// the admin panel. Most describe listed or branded businesses; `scope` says which, and the card shows it.
// Left out on purpose: single-company figures, and figures whose definition does not match the app's measure.
import type { Benchmark } from "@/features/business/benchmarks";

const ICRA_HOSPITALS = "https://www.icra.in/Research/ViewResearchReport/7044";
const EY_HEALTH = "https://www.ey.com/content/dam/ey-unified-site/ey-com/en-in/newsroom/2026/07/ey-healthcare-newsletter-q4-fy-26-and-fy-26-update.pdf";
const HOTELIVATE = "https://www.hospitalitynet.org/news/4135491/the-2026-indian-hospitality-trends-opportunities-report";
const SIDBI = "https://www.sidbi.in/uploads/publicationreport/Understanding-Indian-MSME-sector-Progress-and-Challenges%20-Unabridged-Version-07-07-2025.pdf";
const RBI_OBICUS = "https://www.rbi.org.in/scripts/PublicationsView.aspx?id=24087";
const RBI_ANNUAL = "https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=63008";
const RBI_QUARTER_Q4 = "https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=62946";
const RBI_QUARTER_Q2 = "https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=61676";

const b = (industry: string, kpi: string, low: number, high: number, sourceName: string, sourceUrl: string, period: string, scope: string): Benchmark => ({ industry, kpi, low, high, sourceName, sourceUrl, period, scope, temporary: true });

export const TEMPORARY_BENCHMARKS: Benchmark[] = [
  b("healthcare", "occupancy", 63.5, 63.5, "ICRA", ICRA_HOSPITALS, "FY2026", "11 listed hospital companies"),
  b("healthcare", "margin", 9.5, 23.8, "SIDBI MSME report", SIDBI, "FY2023", "small hospitals in four cities, small samples"),
  b("healthcare", "collectionDays", 30, 137, "SIDBI MSME report", SIDBI, "FY2023", "small hospitals in four cities"),
  // revenue per occupied bed per day × 30
  b("healthcare", "perBed", 993720, 2473050, "EY Healthcare newsletter", EY_HEALTH, "FY2026", "large listed hospital chains"),
  b("hotels", "occupancy", 68.1, 68.1, "Hotelivate", HOTELIVATE, "FY2025-26", "branded hotels"),
  b("hotels", "adr", 8962, 8962, "Hotelivate", HOTELIVATE, "FY2025-26", "branded hotels"),
  b("hotels", "revpar", 6099, 6099, "Hotelivate", HOTELIVATE, "FY2025-26", "branded hotels"),
  b("hotels", "margin", 9.4, 27.8, "SIDBI MSME report", SIDBI, "FY2023", "small hotels in four places, very small samples"),
  b("manufacturing", "utilisation", 74.1, 77.4, "RBI OBICUS survey", RBI_OBICUS, "2025-26 to Q1 2026-27", "surveyed manufacturers"),
  b("manufacturing", "margin", 13.9, 13.9, "RBI", RBI_ANNUAL, "FY2025-26", "listed private manufacturers"),
  b("manufacturing", "staffShare", 5.3, 5.9, "RBI", RBI_QUARTER_Q4, "FY2025-26", "listed private manufacturers"),
  b("retail", "grossMargin", 8, 12, "SIDBI MSME report", SIDBI, "published 2025", "organised grocery retail only"),
  // 365 ÷ inventory holding days
  b("retail", "turnover", 11.1, 26.1, "SIDBI MSME report", SIDBI, "FY2024", "small grocery traders only"),
  b("retail", "collectionDays", 26, 30, "SIDBI MSME report", SIDBI, "FY2024", "small grocery traders only"),
  b("it", "margin", 9.2, 12.2, "SIDBI MSME report", SIDBI, "FY2023", "small IT firms in four cities"),
  b("it", "collectionDays", 74, 114, "SIDBI MSME report", SIDBI, "FY2023", "small IT firms in four cities"),
  b("it", "staffShare", 47.3, 48.8, "RBI", RBI_QUARTER_Q2, "FY2025-26", "listed private IT companies"),
];
