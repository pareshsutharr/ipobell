// Gaps left by a file or a sheet: which questions are still unanswered, and how new figures join what is there.
// Pure.
import { figuresProblem, KPI_SETS, type Figures, type KpiInput, type Months } from "@/features/business/kpi";

export function missingFor(industry: string, figures: Figures | undefined): { needed: KpiInput[]; optional: KpiInput[] } {
  const open = (KPI_SETS[industry]?.inputs ?? []).filter((i) => figures?.[i.key] === undefined);
  return { needed: open.filter((i) => !i.optional), optional: open.filter((i) => i.optional) };
}

/**
 * New figures replace the same figures; anything the new data leaves empty is kept, so an answer typed in the app
 * survives the next reading of the sheet. If the two together cannot be right (more beds occupied than there are),
 * the new data is taken on its own.
 */
export function mergeMonths(industry: string, existing: Months, added: Months): Months {
  const out: Months = { ...existing };
  for (const [month, figures] of Object.entries(added)) {
    const together = { ...existing[month], ...figures };
    out[month] = figuresProblem(industry, together) ? figures : together;
  }
  return out;
}
