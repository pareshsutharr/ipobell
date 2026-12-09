// Version 2, step 1: the industry and business category a KPI dashboard is built for.
// Separate from the sector list used for listed-peer comparison: these are the industries we have KPIs for.
// Pure: no network, no storage.

export interface Industry {
  value: string;
  label: string;
  /** What the owner will be asked to enter, shown so they know what to expect. */
  inputs: string;
  /** What will be worked out from it. */
  kpis: string;
  categories: string[];
}

export const KPI_INDUSTRIES: Industry[] = [
  {
    value: "healthcare",
    label: "Healthcare / Hospitals",
    inputs: "Total beds, occupied beds, average treatment price, patient count, monthly revenue and expenses.",
    kpis: "Bed occupancy rate, revenue per occupied bed, revenue per patient, patient growth, operating margin.",
    categories: ["Multi-speciality hospital", "Single-speciality hospital", "Clinic / Day care", "Diagnostic centre", "Other healthcare"],
  },
  {
    value: "hotels",
    label: "Hotels / Hospitality",
    inputs: "Total rooms, occupied rooms, average room price, bookings, revenue and costs.",
    kpis: "Room occupancy, Average Daily Rate (ADR), Revenue Per Available Room (RevPAR), booking growth, profit margin.",
    categories: ["Business hotel", "Resort", "Budget hotel", "Serviced apartments", "Other hospitality"],
  },
  {
    value: "manufacturing",
    label: "Manufacturing",
    inputs: "Production capacity, actual production, rejected units, raw material expenses, employees and sales.",
    kpis: "Capacity utilisation, production efficiency, rejection rate, cost per unit, operating margin.",
    categories: ["Engineering goods", "Chemicals", "Textile / Apparel", "Food processing", "Pharmaceuticals", "Other manufacturing"],
  },
  {
    value: "retail",
    label: "Retail / Trading",
    inputs: "Sales, customer count, inventory value, purchase costs, expenses and units sold.",
    kpis: "Average transaction value, inventory turnover, gross margin, sales growth, revenue per customer.",
    categories: ["Retail stores", "E-commerce", "Wholesale / Distribution", "Import / Export trading", "Other retail or trading"],
  },
  {
    value: "it",
    label: "IT / Software / Services",
    inputs: "Active clients, monthly revenue and client retention, among others.",
    kpis: "Monthly recurring revenue, retention and margin, among others.",
    categories: ["Software product / SaaS", "IT services", "Consulting / Professional services", "Other services"],
  },
];

export interface IndustrySelection {
  industry: string;
  category: string;
}

export function industryOf(value: string | null | undefined): Industry | null {
  return KPI_INDUSTRIES.find((i) => i.value === value) ?? null;
}

/** A saved selection, only if both halves still exist and belong together. */
export function parseSelection(raw: unknown): IndustrySelection | null {
  const r = raw && typeof raw === "object" ? (raw as { industry?: unknown; category?: unknown }) : null;
  const industry = industryOf(typeof r?.industry === "string" ? r.industry : null);
  return industry && typeof r?.category === "string" && industry.categories.includes(r.category) ? { industry: industry.value, category: r.category } : null;
}

/** The industry to start with, from the sector given at sign-up. Null where the sector does not say. */
export function suggestedIndustry(sector: string | null | undefined): string | null {
  const bySector: Record<string, string> = {
    "Manufacturing / Engineering": "manufacturing",
    "Textile / Apparel": "manufacturing",
    "Chemicals / Specialty": "manufacturing",
    "Retail / E-commerce": "retail",
    "IT / Software Services": "it",
    "Pharma / Healthcare": "healthcare",
  };
  return sector ? (bySector[sector] ?? null) : null;
}
