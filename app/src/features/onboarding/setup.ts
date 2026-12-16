// What the AI setup at the end of onboarding switches on: the KPI dashboard's industry, the news topics, the
// alerts and their industry filter. Pure: the setup screen does the saving.
import type { IndustrySelection } from "@/features/business/industries";
import { KPI_SETS } from "@/features/business/kpi";
import type { NotificationPreferences } from "@/features/ipos/types";
import { topicForSector } from "@/features/news/topics";
import { FILTER_SECTORS } from "@/features/notifications/filters";
import { ALERTS, defaultAlerts, type AlertKey, type Answers, type OnboardingRole } from "@/features/onboarding/questions";

/** The KPI dashboard that fits each sector best. Sectors without a good fit get none, and the owner picks later. */
const KPI_BY_SECTOR: Record<string, IndustrySelection> = {
  "Pharma / Healthcare": { industry: "healthcare", category: "Multi-speciality hospital" },
  "Manufacturing / Engineering": { industry: "manufacturing", category: "Engineering goods" },
  "Infrastructure / EPC": { industry: "manufacturing", category: "Engineering goods" },
  "Textile / Apparel": { industry: "manufacturing", category: "Textile / Apparel" },
  "Chemicals / Specialty": { industry: "manufacturing", category: "Chemicals" },
  "Agro / Food Processing": { industry: "manufacturing", category: "Food processing" },
  "Renewable Energy": { industry: "manufacturing", category: "Other manufacturing" },
  "FMCG / Consumer Goods": { industry: "retail", category: "Wholesale / Distribution" },
  "Retail / E-commerce": { industry: "retail", category: "E-commerce" },
  "IT / Software Services": { industry: "it", category: "IT services" },
};

export function kpiForSector(sector: string | undefined): IndustrySelection | null {
  return sector ? (KPI_BY_SECTOR[sector] ?? null) : null;
}

/** The KPI names the dashboard will show for that industry, in English (the screen translates them). */
export function kpiNames(selection: IndustrySelection | null): string[] {
  return selection ? (KPI_SETS[selection.industry]?.kpis ?? []).map((k) => k.label) : [];
}

/** Each alert's on/off, from the person's switches over the defaults for their role. */
export function alertsOf(role: OnboardingRole, answers: Answers): Record<AlertKey, boolean> {
  return { ...defaultAlerts(role), ...(answers.alerts ?? {}) };
}

/** The notification columns each switch stands for. */
const ALERT_COLUMNS: Record<Exclude<AlertKey, "news">, (keyof NotificationPreferences)[]> = {
  new_ipo: ["new_ipo"],
  open_close: ["opens_today", "closes_today", "closing_soon"],
  listing: ["listing"],
  allotment: ["allotment", "refund_demat"],
};

export interface SetupPlan {
  /** The person's own sector first, then the others they track. "Other" is left out. */
  sectors: string[];
  newsTopics: string[];
  newsNotify: boolean;
  prefs: Partial<Omit<NotificationPreferences, "user_id">>;
  kpi: IndustrySelection | null;
  alertsOn: number;
}

export function buildSetupPlan(role: OnboardingRole, answers: Answers): SetupPlan {
  const own = role === "business" && answers.sector && answers.sector !== "Other" ? [answers.sector] : [];
  const sectors = [...new Set([...own, ...(answers.follow ?? [])])].filter((s) => FILTER_SECTORS.includes(s) && s !== "Other");
  const topics = sectors.map(topicForSector).filter((t): t is string => Boolean(t));
  // An owner thinking about a listing wants SME IPO news; an investor gets the general IPO feed when nothing is chosen.
  const newsTopics = [...new Set(role === "business" ? [...topics, "sme"] : topics.length ? topics : ["ipo"])];
  const on = alertsOf(role, answers);
  const prefs: SetupPlan["prefs"] = {};
  for (const [key, columns] of Object.entries(ALERT_COLUMNS) as [Exclude<AlertKey, "news">, (keyof NotificationPreferences)[]][]) {
    for (const c of columns) (prefs as Record<string, boolean>)[c] = on[key];
  }
  // An owner hears about IPOs in their own industries; an investor keeps every sector (they chose boards instead).
  if (role === "business") prefs.filter_sectors = sectors.length && sectors.length < FILTER_SECTORS.length ? sectors : null;
  return {
    sectors,
    newsTopics,
    newsNotify: on.news,
    prefs,
    kpi: role === "business" ? kpiForSector(answers.sector) : null,
    alertsOn: ALERTS.filter((a) => on[a.key]).length,
  };
}
