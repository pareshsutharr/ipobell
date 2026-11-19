// Forum topics and replies written by app users (public.forum_topics, public.forum_replies), for the moderation page.
import { REPORT_REASON_LABEL } from "./comments.ts";

export const FORUM_CATEGORY_LABEL: Record<string, string> = { general: "General", basics: "New to IPOs", sme: "SME IPOs", allotment: "Allotment", listing: "Listing day", business: "Getting listed" };

export type PostKind = "topic" | "reply";

export interface ModPost {
  kind: PostKind;
  id: string;
  /** The topic this post is, or belongs to. */
  topicTitle: string;
  category: string;
  body: string;
  authorName: string;
  status: "visible" | "hidden";
  hiddenReason: "reports" | "admin" | null;
  createdAt: string;
  reports: { reason: string; count: number }[];
  reportCount: number;
}

export interface ReportRow {
  post_kind: string;
  post_id: string;
  reason: string;
}

const str = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");

export function readPost(kind: PostKind, row: Record<string, unknown>, reports: ReportRow[]): ModPost {
  const mine = reports.filter((r) => r.post_kind === kind && r.post_id === row.id);
  const byReason = new Map<string, number>();
  for (const r of mine) byReason.set(r.reason, (byReason.get(r.reason) ?? 0) + 1);
  const parent = row.topic && typeof row.topic === "object" ? (row.topic as Record<string, unknown>) : {};
  const category = str(kind === "topic" ? row.category : parent.category, 30);
  return {
    kind,
    id: str(row.id, 60),
    topicTitle: str(kind === "topic" ? row.title : parent.title, 140) || "Topic",
    category: FORUM_CATEGORY_LABEL[category] ?? "General",
    body: str(row.body, 1600),
    authorName: str(row.author_name, 60) || "App user",
    status: row.status === "hidden" ? "hidden" : "visible",
    hiddenReason: row.hidden_reason === "reports" || row.hidden_reason === "admin" ? row.hidden_reason : null,
    createdAt: str(row.created_at, 40),
    reports: [...byReason.entries()].map(([reason, count]) => ({ reason: REPORT_REASON_LABEL[reason] ?? "Other", count })).sort((a, b) => b.count - a.count),
    reportCount: mine.length,
  };
}

export type ForumTab = "attention" | "all" | "hidden";

/** Which posts the page shows under each tab. */
export function inForumTab(p: ModPost, tab: ForumTab): boolean {
  if (tab === "hidden") return p.status === "hidden";
  if (tab === "attention") return (p.status === "hidden" && p.hiddenReason === "reports") || (p.status === "visible" && p.reportCount > 0 && p.hiddenReason !== "admin");
  return true;
}

/** Topics and replies in one list, newest first. */
export function mergePosts(topics: ModPost[], replies: ModPost[]): ModPost[] {
  return [...topics, ...replies].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
}

export function forumError(message: string): string {
  if (/forum_(topics|replies|reports)|schema cache|42P01/i.test(message)) return "The forum is not set up on the server yet (migration 20261119000300_forum.sql has not been applied).";
  if (/row-level security|permission denied/i.test(message)) return "Only admins can do this.";
  return "Something went wrong. Please reload and try again.";
}
