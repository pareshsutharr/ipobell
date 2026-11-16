// Which tool a lead is counted under in analytics. Kept apart from the form so it can be tested on its own.
// The admin "Tool journeys" report joins a lead to a tool by this name, so a tool that shares a lead source
// with others (the valuation range and compare tools both send "business-hub") must pass its own name.
import type { ToolName } from "@/lib/analytics";

export const LEAD_TOOL: Record<string, ToolName> = {
  "readiness-tool": "readiness",
  "eligibility-check": "eligibility",
  "issue-size-calculator": "issue_size",
  "issue-cost-estimator": "issue_cost",
  "sme-ipo-checklist": "checklist",
  "book-call": "book_call",
  "business-hub": "book_call",
  "balance-sheet-check": "health_check",
};

/** The tool name sent with a lead_submit event. An explicit tool wins over the one implied by the source. */
export function leadTool(source: string, tool?: ToolName): ToolName {
  return tool ?? LEAD_TOOL[source] ?? "book_call";
}
