// The measures an industry benchmark can be entered for. The keys are the app's (features/business/kpi.ts);
// a test in the app fails if they drift apart.

export interface Measure {
  key: string;
  label: string;
  unit: "%" | "₹" | "₹ lakh" | "days" | "times" | "units";
}

const m = (key: string, label: string, unit: Measure["unit"]): Measure => ({ key, label, unit });
const COMMON = [m("collectionDays", "Days to collect money", "days"), m("staffShare", "Staff cost share", "%")];

export const INDUSTRIES: { value: string; label: string; measures: Measure[] }[] = [
  {
    value: "healthcare",
    label: "Healthcare / Hospitals",
    measures: [m("occupancy", "Bed occupancy", "%"), m("perBed", "Revenue per occupied bed (a month)", "₹"), m("perPatient", "Revenue per patient", "₹"), m("patientGrowth", "Patient growth (a month)", "%"), m("margin", "Operating margin", "%"), ...COMMON],
  },
  {
    value: "hotels",
    label: "Hotels / Hospitality",
    measures: [m("occupancy", "Room occupancy", "%"), m("adr", "Average Daily Rate (ADR)", "₹"), m("revpar", "RevPAR", "₹"), m("bookingGrowth", "Booking growth (a month)", "%"), m("margin", "Profit margin", "%"), ...COMMON, m("commissionShare", "Commission share", "%")],
  },
  {
    value: "manufacturing",
    label: "Manufacturing",
    measures: [m("utilisation", "Capacity utilisation", "%"), m("perEmployee", "Good units per employee", "units"), m("rejection", "Rejection rate", "%"), m("unitCost", "Cost per good unit", "₹"), m("margin", "Operating margin", "%"), m("onTime", "On-time delivery", "%"), ...COMMON],
  },
  {
    value: "retail",
    label: "Retail / Trading",
    measures: [m("billValue", "Average bill value", "₹"), m("turnover", "Inventory turnover (a year)", "times"), m("grossMargin", "Gross margin", "%"), m("salesGrowth", "Sales growth (a month)", "%"), m("perCustomer", "Revenue per customer", "₹"), m("returnRate", "Return rate", "%"), ...COMMON],
  },
  {
    value: "it",
    label: "IT / Software / Services",
    measures: [m("mrr", "Monthly recurring revenue", "₹ lakh"), m("retention", "Client retention", "%"), m("perClient", "Revenue per client", "₹"), m("revenueGrowth", "Revenue growth (a month)", "%"), m("margin", "Profit margin", "%"), m("perPerson", "Revenue per person (a month)", "₹"), ...COMMON],
  },
];

export interface BenchmarkDraft {
  low: string;
  high: string;
  source_name: string;
  source_url: string;
  period: string;
  published: boolean;
}

/** What stops a row being saved, as a sentence; null if it can be. Matches the database checks. */
export function draftProblem(d: BenchmarkDraft): string | null {
  const low = Number(d.low);
  const high = Number(d.high);
  if (d.low.trim() === "" || d.high.trim() === "" || !Number.isFinite(low) || !Number.isFinite(high)) return "Enter both ends of the range as numbers.";
  if (low > high) return "The low end cannot be more than the high end.";
  if (d.source_name.trim().length < 3) return "Say where the figure comes from.";
  if (d.source_url.trim() && !/^https:\/\//.test(d.source_url.trim())) return "The link must start with https://";
  return null;
}
