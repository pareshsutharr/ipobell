// Version 2: the monthly figures an owner enters and the KPIs worked out from them, per industry.
// Pure: no network, no storage. A KPI with a missing figure (or a zero divisor) is null, never a guess.
// The labels, questions and other wording below stay in English as data; `say(t, text)` shows them in the chosen
// language. Functions that write a sentence take an optional `t` and write English without one.
import type { Translate, TranslationKey, Vars } from "@/lib/i18n";
import { myBusinessEn } from "@/lib/i18n/areas/myBusiness";
import { en } from "@/lib/i18n/en";

/** English wording, for callers that do not pass a language (tests, and text sent to our team). */
export const englishT: Translate = (key: TranslationKey, vars?: Vars) => {
  const text: string = en[key];
  return vars ? text.replace(/\{(\w+)\}/g, (whole: string, name: string) => (name in vars ? String(vars[name]) : whole)) : text;
};

const BY_TEXT = new Map<string, TranslationKey>(Object.entries(myBusinessEn).map(([key, text]) => [text, key as TranslationKey]));

/** A fixed English phrase of the business data (a measure, a question, a category…) in the chosen language. Text
 *  that is not one of those phrases (a company name, a sector from the server) comes back unchanged. */
export function say(t: Translate, english: string): string {
  const key = BY_TEXT.get(english);
  return key ? t(key) : english;
}

export type Unit = "percent" | "rupees" | "lakh" | "count" | "times";

export interface KpiInput {
  key: string;
  label: string;
  hint?: string;
  /** rupees = ₹, lakh = ₹ lakh, count = a plain number */
  unit: "rupees" | "lakh" | "count";
  /** Extra measures: the dashboard works without them. */
  optional?: boolean;
  /** Rarely changes (beds, rooms, capacity): carried forward from the month before. */
  fixed?: boolean;
  /** Cannot be larger than this other figure. */
  atMost?: string;
}

export type Figures = Record<string, number>;
/** "2026-11" → what was entered for that month. */
export type Months = Record<string, Figures>;

export interface Kpi {
  key: string;
  label: string;
  unit: Unit;
  /** In plain words, how it is worked out. */
  how: string;
  /** Which direction is usually welcome; null where neither is. */
  better: "up" | "down" | null;
  value: (now: Figures, before: Figures | null) => number | null;
}

const LAKH = 100_000;
const has = (v: number | undefined): v is number => typeof v === "number" && Number.isFinite(v);
const div = (a: number | undefined, b: number | undefined, times = 1): number | null => (has(a) && has(b) && b !== 0 ? (a / b) * times : null);
const sum = (...v: (number | undefined)[]): number | undefined => (v.every(has) ? (v as number[]).reduce((a, b) => a + b, 0) : undefined);
const minus = (a: number | undefined, b: number | undefined): number | undefined => (has(a) && has(b) ? a - b : undefined);
const growth = (key: string) => (now: Figures, before: Figures | null): number | null => div(minus(now[key], before?.[key]), before?.[key], 100);
const margin = (income: string, ...costs: string[]) => (f: Figures): number | null => div(minus(f[income], sum(...costs.map((c) => f[c]))), f[income], 100);

export const KPI_SETS: Record<string, { inputs: KpiInput[]; kpis: Kpi[] }> = {
  healthcare: {
    inputs: [
      { key: "totalBeds", label: "Total beds", unit: "count", fixed: true },
      { key: "occupiedBeds", label: "Occupied beds (daily average)", unit: "count", atMost: "totalBeds" },
      { key: "treatmentPrice", label: "Average treatment price", unit: "rupees" },
      { key: "patients", label: "Patients this month", unit: "count" },
      { key: "revenue", label: "Revenue this month", unit: "lakh" },
      { key: "expenses", label: "Expenses this month", unit: "lakh" },
      { key: "staffCost", label: "Salaries and wages", unit: "lakh", optional: true, atMost: "expenses" },
      { key: "receivables", label: "Money yet to be received", unit: "lakh", optional: true },
    ],
    kpis: [
      { key: "occupancy", label: "Bed occupancy", unit: "percent", better: "up", how: "Occupied beds ÷ total beds", value: (f) => div(f.occupiedBeds, f.totalBeds, 100) },
      { key: "perBed", label: "Revenue per occupied bed", unit: "rupees", better: "up", how: "Revenue ÷ occupied beds", value: (f) => div(f.revenue, f.occupiedBeds, LAKH) },
      { key: "perPatient", label: "Revenue per patient", unit: "rupees", better: "up", how: "Revenue ÷ patients", value: (f) => div(f.revenue, f.patients, LAKH) },
      { key: "patientGrowth", label: "Patient growth", unit: "percent", better: "up", how: "Change in patients from the month before", value: growth("patients") },
      { key: "margin", label: "Operating margin", unit: "percent", better: "up", how: "(Revenue − expenses) ÷ revenue", value: margin("revenue", "expenses") },
      { key: "collectionDays", label: "Days to collect money", unit: "count", better: "down", how: "Money yet to be received ÷ month's income × 30", value: (f) => div(f.receivables, f.revenue, 30) },
      { key: "staffShare", label: "Staff cost share", unit: "percent", better: "down", how: "Staff cost ÷ income", value: (f) => div(f.staffCost, f.revenue, 100) },
    ],
  },
  hotels: {
    inputs: [
      { key: "totalRooms", label: "Total rooms", unit: "count", fixed: true },
      { key: "occupiedRooms", label: "Occupied rooms (daily average)", unit: "count", atMost: "totalRooms" },
      { key: "roomPrice", label: "Average room price per night", unit: "rupees" },
      { key: "bookings", label: "Bookings this month", unit: "count" },
      { key: "revenue", label: "Revenue this month", unit: "lakh" },
      { key: "costs", label: "Costs this month", unit: "lakh" },
      { key: "commission", label: "Online booking commission", unit: "lakh", optional: true, atMost: "costs" },
      { key: "staffCost", label: "Salaries and wages", unit: "lakh", optional: true, atMost: "costs" },
      { key: "receivables", label: "Money yet to be received", unit: "lakh", optional: true },
    ],
    kpis: [
      { key: "occupancy", label: "Room occupancy", unit: "percent", better: "up", how: "Occupied rooms ÷ total rooms", value: (f) => div(f.occupiedRooms, f.totalRooms, 100) },
      { key: "adr", label: "Average Daily Rate (ADR)", unit: "rupees", better: "up", how: "Average room price per night", value: (f) => (has(f.roomPrice) ? f.roomPrice : null) },
      { key: "revpar", label: "RevPAR", unit: "rupees", better: "up", how: "Average room price × room occupancy", value: (f) => div(has(f.roomPrice) && has(f.occupiedRooms) ? f.roomPrice * f.occupiedRooms : undefined, f.totalRooms) },
      { key: "bookingGrowth", label: "Booking growth", unit: "percent", better: "up", how: "Change in bookings from the month before", value: growth("bookings") },
      { key: "margin", label: "Profit margin", unit: "percent", better: "up", how: "(Revenue − costs) ÷ revenue", value: margin("revenue", "costs") },
      { key: "collectionDays", label: "Days to collect money", unit: "count", better: "down", how: "Money yet to be received ÷ month's income × 30", value: (f) => div(f.receivables, f.revenue, 30) },
      { key: "staffShare", label: "Staff cost share", unit: "percent", better: "down", how: "Staff cost ÷ income", value: (f) => div(f.staffCost, f.revenue, 100) },
      { key: "commissionShare", label: "Commission share", unit: "percent", better: "down", how: "Online commission ÷ revenue", value: (f) => div(f.commission, f.revenue, 100) },
    ],
  },
  manufacturing: {
    inputs: [
      { key: "capacity", label: "Production capacity (units a month)", unit: "count", fixed: true },
      { key: "production", label: "Actual production (units)", unit: "count" },
      { key: "rejected", label: "Rejected units", unit: "count", atMost: "production" },
      { key: "employees", label: "Employees", unit: "count", fixed: true },
      { key: "sales", label: "Sales this month", unit: "lakh" },
      { key: "material", label: "Raw material expenses", unit: "lakh" },
      { key: "otherCosts", label: "Other operating expenses", unit: "lakh" },
      { key: "ordersDue", label: "Orders due this month", unit: "count", optional: true },
      { key: "ordersOnTime", label: "Orders delivered on time", unit: "count", optional: true, atMost: "ordersDue" },
      { key: "staffCost", label: "Salaries and wages", unit: "lakh", optional: true, atMost: "otherCosts" },
      { key: "receivables", label: "Money yet to be received", unit: "lakh", optional: true },
    ],
    kpis: [
      { key: "utilisation", label: "Capacity utilisation", unit: "percent", better: "up", how: "Production ÷ capacity", value: (f) => div(f.production, f.capacity, 100) },
      { key: "perEmployee", label: "Good units per employee", unit: "count", better: "up", how: "(Production − rejected) ÷ employees", value: (f) => div(minus(f.production, f.rejected), f.employees) },
      { key: "rejection", label: "Rejection rate", unit: "percent", better: "down", how: "Rejected ÷ production", value: (f) => div(f.rejected, f.production, 100) },
      { key: "unitCost", label: "Cost per good unit", unit: "rupees", better: "down", how: "(Raw material + other expenses) ÷ good units", value: (f) => div(sum(f.material, f.otherCosts), minus(f.production, f.rejected), LAKH) },
      { key: "margin", label: "Operating margin", unit: "percent", better: "up", how: "(Sales − raw material − other expenses) ÷ sales", value: margin("sales", "material", "otherCosts") },
      { key: "onTime", label: "On-time delivery", unit: "percent", better: "up", how: "Orders delivered on time ÷ orders due", value: (f) => div(f.ordersOnTime, f.ordersDue, 100) },
      { key: "collectionDays", label: "Days to collect money", unit: "count", better: "down", how: "Money yet to be received ÷ month's income × 30", value: (f) => div(f.receivables, f.sales, 30) },
      { key: "staffShare", label: "Staff cost share", unit: "percent", better: "down", how: "Staff cost ÷ income", value: (f) => div(f.staffCost, f.sales, 100) },
    ],
  },
  retail: {
    inputs: [
      { key: "sales", label: "Sales this month", unit: "lakh" },
      { key: "bills", label: "Number of bills / orders", unit: "count" },
      { key: "customers", label: "Customers", unit: "count" },
      { key: "inventory", label: "Inventory value (month end)", unit: "lakh" },
      { key: "purchases", label: "Purchase cost of goods sold", unit: "lakh" },
      { key: "expenses", label: "Other expenses", unit: "lakh" },
      { key: "units", label: "Units sold", unit: "count" },
      { key: "returns", label: "Goods returned by customers", unit: "lakh", optional: true, atMost: "sales" },
      { key: "staffCost", label: "Salaries and wages", unit: "lakh", optional: true, atMost: "expenses" },
      { key: "receivables", label: "Money yet to be received", unit: "lakh", optional: true },
    ],
    kpis: [
      { key: "billValue", label: "Average bill value", unit: "rupees", better: "up", how: "Sales ÷ bills", value: (f) => div(f.sales, f.bills, LAKH) },
      { key: "turnover", label: "Inventory turnover (a year)", unit: "times", better: "up", how: "Purchase cost × 12 ÷ inventory", value: (f) => div(f.purchases, f.inventory, 12) },
      { key: "grossMargin", label: "Gross margin", unit: "percent", better: "up", how: "(Sales − purchase cost) ÷ sales", value: margin("sales", "purchases") },
      { key: "salesGrowth", label: "Sales growth", unit: "percent", better: "up", how: "Change in sales from the month before", value: growth("sales") },
      { key: "perCustomer", label: "Revenue per customer", unit: "rupees", better: "up", how: "Sales ÷ customers", value: (f) => div(f.sales, f.customers, LAKH) },
      { key: "returnRate", label: "Return rate", unit: "percent", better: "down", how: "Returns ÷ sales", value: (f) => div(f.returns, f.sales, 100) },
      { key: "collectionDays", label: "Days to collect money", unit: "count", better: "down", how: "Money yet to be received ÷ month's income × 30", value: (f) => div(f.receivables, f.sales, 30) },
      { key: "staffShare", label: "Staff cost share", unit: "percent", better: "down", how: "Staff cost ÷ income", value: (f) => div(f.staffCost, f.sales, 100) },
    ],
  },
  it: {
    inputs: [
      { key: "clients", label: "Active clients (month end)", unit: "count" },
      { key: "lost", label: "Clients lost this month", unit: "count" },
      { key: "recurring", label: "Monthly recurring revenue", unit: "lakh" },
      { key: "revenue", label: "Total revenue this month", unit: "lakh" },
      { key: "expenses", label: "Expenses this month", unit: "lakh" },
      { key: "employees", label: "People in the team", unit: "count", optional: true },
      { key: "staffCost", label: "Salaries and wages", unit: "lakh", optional: true, atMost: "expenses" },
      { key: "receivables", label: "Money yet to be received", unit: "lakh", optional: true },
    ],
    kpis: [
      { key: "mrr", label: "Monthly recurring revenue", unit: "lakh", better: "up", how: "As entered", value: (f) => (has(f.recurring) ? f.recurring : null) },
      { key: "retention", label: "Client retention", unit: "percent", better: "up", how: "Active clients ÷ (active + lost)", value: (f) => div(f.clients, sum(f.clients, f.lost), 100) },
      { key: "perClient", label: "Revenue per client", unit: "rupees", better: "up", how: "Total revenue ÷ active clients", value: (f) => div(f.revenue, f.clients, LAKH) },
      { key: "revenueGrowth", label: "Revenue growth", unit: "percent", better: "up", how: "Change in revenue from the month before", value: growth("revenue") },
      { key: "margin", label: "Profit margin", unit: "percent", better: "up", how: "(Revenue − expenses) ÷ revenue", value: margin("revenue", "expenses") },
      { key: "perPerson", label: "Revenue per person", unit: "rupees", better: "up", how: "Total revenue ÷ people in the team", value: (f) => div(f.revenue, f.employees, LAKH) },
      { key: "collectionDays", label: "Days to collect money", unit: "count", better: "down", how: "Money yet to be received ÷ month's income × 30", value: (f) => div(f.receivables, f.revenue, 30) },
      { key: "staffShare", label: "Staff cost share", unit: "percent", better: "down", how: "Staff cost ÷ income", value: (f) => div(f.staffCost, f.revenue, 100) },
    ],
  },
};


export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function shiftMonth(key: string, by: number): string {
  const [y, m] = key.split("-").map(Number);
  return monthKey(new Date(y, m - 1 + by, 1));
}

/** "November 2026", or "Nov" when short. */
export function monthLabel(key: string, short = false, t: Translate = englishT): string {
  const [y, m] = key.split("-").map(Number);
  if (!(m >= 1 && m <= 12)) return "";
  const name = t(`myBusiness.${short ? "mon" : "month"}.${m}` as TranslationKey);
  return short ? name : `${name} ${y}`;
}

export function formatKpi(value: number | null, unit: Unit): string {
  if (value === null) return "—";
  const n = (digits: number) => value.toLocaleString("en-IN", { maximumFractionDigits: digits });
  if (unit === "percent") return `${n(1)}%`;
  if (unit === "rupees") return `₹${n(0)}`;
  if (unit === "lakh") return `₹${n(2)} L`;
  if (unit === "times") return `${n(1)}×`;
  return n(1);
}

export interface Change {
  /** "+4.2 points", "−6%" */
  text: string;
  direction: "up" | "down" | "same";
  /** true = welcome, false = worth a look, null = neither */
  good: boolean | null;
}

/** This month against the month before. Percentages are compared in points, everything else in per cent. */
export function changeOf(now: number | null, before: number | null, kpi: Pick<Kpi, "unit" | "better">, t: Translate = englishT): Change | null {
  if (now === null || before === null) return null;
  const diff = kpi.unit === "percent" ? now - before : before === 0 ? null : ((now - before) / Math.abs(before)) * 100;
  if (diff === null) return null;
  const size = Math.abs(diff).toLocaleString("en-IN", { maximumFractionDigits: 1 });
  const direction = size === "0" ? "same" : diff > 0 ? "up" : "down";
  const signed = `${diff > 0 ? "+" : "−"}${size}`;
  const text = direction === "same" ? t("myBusiness.change.none") : kpi.unit === "percent" ? t("myBusiness.change.points", { change: signed }) : `${signed}%`;
  return { text, direction, good: direction === "same" || !kpi.better ? null : direction === kpi.better };
}

/** What stops these figures being saved, as a sentence; null if they can be. */
export function figuresProblem(industry: string, f: Figures, t: Translate = englishT): string | null {
  const inputs = KPI_SETS[industry]?.inputs ?? [];
  if (!inputs.some((i) => has(f[i.key]))) return t("myBusiness.err.atLeastOne");
  for (const i of inputs) {
    if (has(f[i.key]) && f[i.key] < 0) return t("myBusiness.err.belowZero", { label: say(t, i.label) });
    const limit = i.atMost ? inputs.find((x) => x.key === i.atMost) : undefined;
    if (limit && has(f[i.key]) && has(f[limit.key]) && f[i.key] > f[limit.key]) return t("myBusiness.err.moreThan", { label: say(t, i.label), limit: say(t, limit.label).toLowerCase() });
  }
  return null;
}

/** Saved months from storage, keeping only well-formed months and finite numbers. */
export function parseMonths(raw: unknown): Months {
  const out: Months = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key) || !value || typeof value !== "object") continue;
    const figures = Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([, v]) => typeof v === "number" && Number.isFinite(v))) as Figures;
    if (Object.keys(figures).length) out[key] = figures;
  }
  return out;
}

/** What a new month starts with: the figures that rarely change, from the latest earlier month. */
export function carriedForward(industry: string, months: Months, key: string): Figures {
  const earlier = Object.keys(months).filter((k) => k < key).sort().reverse();
  const out: Figures = {};
  for (const input of KPI_SETS[industry]?.inputs ?? []) {
    if (!input.fixed) continue;
    const from = earlier.find((k) => has(months[k][input.key]));
    if (from) out[input.key] = months[from][input.key];
  }
  return out;
}

/** Each figure asked as a plain question, one to a screen. */
export const QUESTIONS: Record<string, Record<string, string>> = {
  healthcare: {
    totalBeds: "How many beds does your hospital have?",
    occupiedBeds: "On an average day, how many beds were occupied?",
    treatmentPrice: "What was the average price of a treatment?",
    patients: "How many patients did you treat in the month?",
    revenue: "What was your revenue for the month?",
    expenses: "What were your expenses for the month?",
    staffCost: "How much did you pay in salaries and wages?",
    receivables: "How much is still to be received from patients, insurers and schemes?",
  },
  hotels: {
    totalRooms: "How many rooms does your hotel have?",
    occupiedRooms: "On an average night, how many rooms were occupied?",
    roomPrice: "What was the average room price per night?",
    bookings: "How many bookings did you get in the month?",
    revenue: "What was your revenue for the month?",
    costs: "What were your costs for the month?",
    staffCost: "How much did you pay in salaries and wages?",
    receivables: "How much money is still to be received from customers?",
    commission: "How much commission did online booking sites take?",
  },
  manufacturing: {
    capacity: "How many units can you make in a month?",
    production: "How many units did you actually make?",
    rejected: "How many units were rejected?",
    employees: "How many people work in the business?",
    sales: "What were your sales for the month?",
    material: "How much did you spend on raw material?",
    otherCosts: "What were your other operating expenses?",
    staffCost: "How much did you pay in salaries and wages?",
    receivables: "How much money is still to be received from customers?",
    ordersDue: "How many orders were due this month?",
    ordersOnTime: "How many of them were delivered on time?",
  },
  retail: {
    sales: "What were your sales for the month?",
    bills: "How many bills or orders did you make?",
    customers: "How many customers did you serve?",
    inventory: "What was your stock worth at month end?",
    purchases: "What did the goods you sold cost you?",
    expenses: "What were your other expenses?",
    units: "How many units did you sell?",
    staffCost: "How much did you pay in salaries and wages?",
    receivables: "How much money is still to be received from customers?",
    returns: "What was the value of goods customers returned?",
  },
  it: {
    clients: "How many active clients did you have at month end?",
    lost: "How many clients did you lose in the month?",
    recurring: "What is your monthly recurring revenue?",
    revenue: "What was your total revenue for the month?",
    expenses: "What were your expenses for the month?",
    staffCost: "How much did you pay in salaries and wages?",
    receivables: "How much money is still to be received from customers?",
    employees: "How many people are in your team?",
  },
};

/** Money coming in and going out each month, for the comparison chart. */
export const MONEY: Record<string, { income: string; costs: string[]; incomeLabel: string; costLabel: string }> = {
  healthcare: { income: "revenue", costs: ["expenses"], incomeLabel: "Revenue", costLabel: "Expenses" },
  hotels: { income: "revenue", costs: ["costs"], incomeLabel: "Revenue", costLabel: "Costs" },
  manufacturing: { income: "sales", costs: ["material", "otherCosts"], incomeLabel: "Sales", costLabel: "Expenses" },
  retail: { income: "sales", costs: ["purchases", "expenses"], incomeLabel: "Sales", costLabel: "Costs" },
  it: { income: "revenue", costs: ["expenses"], incomeLabel: "Revenue", costLabel: "Expenses" },
};

export function moneyOf(industry: string, f: Figures | undefined): { income: number | null; cost: number | null } {
  const m = MONEY[industry];
  if (!m || !f) return { income: null, cost: null };
  const costs = m.costs.map((c) => f[c]);
  return { income: has(f[m.income]) ? f[m.income] : null, cost: costs.every(has) ? (costs as number[]).reduce((a, b) => a + b, 0) : null };
}

const EXAMPLE: Record<string, Figures> = {
  healthcare: { totalBeds: 100, occupiedBeds: 74, treatmentPrice: 18000, patients: 620, revenue: 155, expenses: 122, staffCost: 48, receivables: 62 },
  hotels: { totalRooms: 60, occupiedRooms: 41, roomPrice: 4200, bookings: 780, revenue: 62, costs: 44, commission: 7, staffCost: 14, receivables: 6 },
  manufacturing: { capacity: 10000, production: 8200, rejected: 190, employees: 85, sales: 240, material: 132, otherCosts: 66, ordersDue: 60, ordersOnTime: 52, staffCost: 28, receivables: 310 },
  retail: { sales: 85, bills: 4200, customers: 3100, inventory: 110, purchases: 61, expenses: 14, units: 9800, returns: 2, staffCost: 7, receivables: 9 },
  it: { clients: 48, lost: 2, recurring: 32, revenue: 46, expenses: 33, employees: 40, staffCost: 24, receivables: 58 },
};

/** Six made-up months ending at `last`, to show what the dashboard looks like. Never saved. */
export function exampleMonths(industry: string, last: string): Months {
  const base = EXAMPLE[industry] ?? {};
  const steps = [0.84, 0.89, 0.87, 0.93, 0.96, 1];
  const inputs = KPI_SETS[industry]?.inputs ?? [];
  return Object.fromEntries(
    steps.map((s, i) => [
      shiftMonth(last, i - steps.length + 1),
      Object.fromEntries(inputs.map((x) => [x.key, x.fixed ? base[x.key] : Math.round(base[x.key] * (x.unit === "count" || x.unit === "rupees" ? s : s * (x.key === "expenses" || x.key === "costs" ? 1 + (1 - s) / 2 : 1)))])),
    ]),
  );
}

/** What the business has and how much of it was used: asked together, the total first. */
export const CAPACITY: Record<string, { total: string; used: string; title: string; unit: string; usedWord: string; freeWord: string }> = {
  healthcare: { total: "totalBeds", used: "occupiedBeds", title: "Your beds", unit: "beds", usedWord: "occupied", freeWord: "empty" },
  hotels: { total: "totalRooms", used: "occupiedRooms", title: "Your rooms", unit: "rooms", usedWord: "occupied", freeWord: "empty" },
  manufacturing: { total: "capacity", used: "production", title: "Your production", unit: "units", usedWord: "made", freeWord: "unused capacity" },
};

export interface CapacityUse {
  total: number;
  used: number;
  free: number;
  percent: number;
}

export function capacityUse(industry: string, f: Figures | undefined): CapacityUse | null {
  const c = CAPACITY[industry];
  const total = c && f ? f[c.total] : undefined;
  const used = c && f ? f[c.used] : undefined;
  return has(total) && has(used) && total > 0 ? { total, used, free: Math.max(0, total - used), percent: (used / total) * 100 } : null;
}

/** The questions in the order an owner thinks about the business; each group is one screen. */
export const GROUPS: Record<string, { title: string; icon: string; keys: string[]; optional?: boolean }[]> = {
  healthcare: [
    { title: "Your beds", icon: "bed", keys: ["totalBeds", "occupiedBeds"] },
    { title: "Your patients", icon: "people", keys: ["patients", "treatmentPrice"] },
    { title: "Your money", icon: "cash", keys: ["revenue", "expenses"] },
    { title: "Cash and staff", icon: "wallet", keys: ["staffCost", "receivables"], optional: true },
  ],
  hotels: [
    { title: "Your rooms", icon: "bed", keys: ["totalRooms", "occupiedRooms"] },
    { title: "Price and bookings", icon: "calendar", keys: ["roomPrice", "bookings"] },
    { title: "Your money", icon: "cash", keys: ["revenue", "costs"] },
    { title: "Commission, cash and staff", icon: "wallet", keys: ["commission", "staffCost", "receivables"], optional: true },
  ],
  manufacturing: [
    { title: "Your production", icon: "construct", keys: ["capacity", "production"] },
    { title: "Quality and people", icon: "shield-checkmark", keys: ["rejected", "employees"] },
    { title: "Your money", icon: "cash", keys: ["sales", "material", "otherCosts"] },
    { title: "Delivery, cash and wages", icon: "wallet", keys: ["ordersDue", "ordersOnTime", "staffCost", "receivables"], optional: true },
  ],
  retail: [
    { title: "Sales and customers", icon: "cart", keys: ["sales", "bills", "customers", "units"] },
    { title: "Stock and buying", icon: "cube", keys: ["inventory", "purchases"] },
    { title: "Other expenses", icon: "cash", keys: ["expenses"] },
    { title: "Returns, cash and staff", icon: "wallet", keys: ["returns", "staffCost", "receivables"], optional: true },
  ],
  it: [
    { title: "Your clients", icon: "people", keys: ["clients", "lost"] },
    { title: "Your money", icon: "cash", keys: ["recurring", "revenue", "expenses"] },
    { title: "Team and cash", icon: "wallet", keys: ["employees", "staffCost", "receivables"], optional: true },
  ],
};
