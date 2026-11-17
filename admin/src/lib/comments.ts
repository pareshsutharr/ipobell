// IPO comments written by app users (public.ipo_comments), for the moderation page.

export const REPORT_REASON_LABEL: Record<string, string> = { spam: "Spam or advertising", tips: "Paid tips or a group invite", abuse: "Abusive or hateful", false: "False or misleading", other: "Something else" };

export interface ModComment {
  id: string;
  ipoId: string;
  ipoName: string;
  body: string;
  authorName: string;
  status: "visible" | "hidden";
  hiddenReason: "reports" | "admin" | null;
  createdAt: string;
  reports: { reason: string; count: number }[];
  reportCount: number;
}

const str = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");

export function readComment(row: Record<string, unknown>, reports: { comment_id: string; reason: string }[]): ModComment {
  const mine = reports.filter((r) => r.comment_id === row.id);
  const byReason = new Map<string, number>();
  for (const r of mine) byReason.set(r.reason, (byReason.get(r.reason) ?? 0) + 1);
  const ipo = row.ipo && typeof row.ipo === "object" ? (row.ipo as Record<string, unknown>) : {};
  return {
    id: str(row.id, 60),
    ipoId: str(row.ipo_id, 60),
    ipoName: str(ipo.display_name, 120) || str(ipo.name, 120) || "IPO",
    body: str(row.body, 600),
    authorName: str(row.author_name, 60) || "App user",
    status: row.status === "hidden" ? "hidden" : "visible",
    hiddenReason: row.hidden_reason === "reports" || row.hidden_reason === "admin" ? row.hidden_reason : null,
    createdAt: str(row.created_at, 40),
    reports: [...byReason.entries()].map(([reason, count]) => ({ reason: REPORT_REASON_LABEL[reason] ?? "Other", count })).sort((a, b) => b.count - a.count),
    reportCount: mine.length,
  };
}

/** Which comments the page shows under each tab. */
export function inTab(c: ModComment, tab: "attention" | "all" | "hidden"): boolean {
  if (tab === "hidden") return c.status === "hidden";
  if (tab === "attention") return (c.status === "hidden" && c.hiddenReason === "reports") || (c.status === "visible" && c.reportCount > 0 && c.hiddenReason !== "admin");
  return true;
}

export function commentsError(message: string): string {
  if (/ipo_comments|schema cache|42P01/i.test(message)) return "Comments are not set up on the server yet (the database migration has not been applied).";
  if (/row-level security|permission denied/i.test(message)) return "Only admins can do this.";
  return "Something went wrong. Please reload and try again.";
}
