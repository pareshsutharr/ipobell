// One owner, several businesses: each company has its own industry, monthly figures and targets. Pure.
import { parseSelection, type IndustrySelection } from "@/features/business/industries";

/** The first company. Its figures keep the keys used before there could be more than one. */
export const MAIN_ID = "main";
export const MAX_COMPANIES = 10;

export interface Company {
  id: string;
  name: string;
  /** Null until an industry has been chosen. */
  selection: IndustrySelection | null;
}

export function cleanName(raw: unknown): string {
  return typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, 60) : "";
}

/** The extra companies as saved; anything malformed is dropped. */
export function parseCompanies(raw: unknown): Company[] {
  if (!Array.isArray(raw)) return [];
  const out: Company[] = [];
  for (const item of raw) {
    const r = item && typeof item === "object" ? (item as { id?: unknown; name?: unknown; selection?: unknown }) : null;
    const id = typeof r?.id === "string" ? r.id : "";
    const name = cleanName(r?.name);
    if (!/^c[0-9a-z]+$/.test(id) || !name || out.some((c) => c.id === id)) continue;
    out.push({ id, name, selection: parseSelection(r?.selection) });
  }
  return out.slice(0, MAX_COMPANIES - 1);
}

export function dataKey(base: string, userId: string, companyId: string, industry: string): string {
  return companyId === MAIN_ID ? `${base}:${userId}:${industry}` : `${base}:${userId}:${companyId}:${industry}`;
}

/** The main company is listed once it has an industry, or while there is no other. */
export function listCompanies(mainName: string, main: IndustrySelection | null, others: Company[], fallbackName = "My company"): Company[] {
  const first: Company = { id: MAIN_ID, name: cleanName(mainName) || fallbackName, selection: main };
  return main || others.length === 0 ? [first, ...others] : others;
}

export function activeCompany(companies: Company[], wanted: string | null): Company {
  return companies.find((c) => c.id === wanted) ?? companies[0];
}
