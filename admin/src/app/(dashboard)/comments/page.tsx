import Link from "next/link";

import { CommentActions } from "@/components/comments/CommentActions";
import { Badge, Card, EmptyState, ErrorBanner, PageHeader } from "@/components/ui";
import { commentsError, inTab, readComment } from "@/lib/comments";
import { dateTime } from "@/lib/format";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Comments" };
export const dynamic = "force-dynamic";

const TABS = [
  { key: "attention", label: "Needs a look" },
  { key: "all", label: "All" },
  { key: "hidden", label: "Hidden" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default async function CommentsPage({ searchParams }: PageProps<"/comments">) {
  const sp = await searchParams;
  const tab: Tab = sp.show === "all" || sp.show === "hidden" ? sp.show : "attention";
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("ipo_comments").select("id, ipo_id, body, author_name, status, hidden_reason, created_at, ipo:ipos(name, display_name)").order("created_at", { ascending: false }).limit(400);
  const ids = ((data ?? []) as { id: string }[]).map((r) => r.id);
  const { data: reportRows } = ids.length ? await supabase.from("ipo_comment_reports").select("comment_id, reason").in("comment_id", ids) : { data: [] };
  const all = ((data ?? []) as Record<string, unknown>[]).map((r) => readComment(r, (reportRows ?? []) as { comment_id: string; reason: string }[]));
  const rows = all.filter((c) => inTab(c, tab));
  const count = (t: Tab) => all.filter((c) => inTab(c, t)).length;

  return (
    <>
      <PageHeader title="Comments" subtitle="What app users wrote on IPO pages. Hide or delete what breaks the rules: spam, paid tips, abuse, or false claims about a company. The text of a comment cannot be edited." />
      <ErrorBanner message={error ? commentsError(error.message) : null} />
      <div className="flex gap-2 mb-4">
        {TABS.map((t) => (
          <Link key={t.key} href={`/comments?show=${t.key}` as never} className={`h-9 px-4 inline-flex items-center rounded-[10px] text-[13px] border ${tab === t.key ? "bg-navy text-white border-navy" : "bg-white text-ink-2 border-line-strong hover:border-ink-3"}`}>
            {t.label} · {count(t.key)}
          </Link>
        ))}
      </div>
      <p className="text-ink-3 text-[13px] mb-4">A comment reported by three different people is hidden automatically and waits here. “Put back” makes it visible again and it will not be hidden by reports a second time.</p>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState title={tab === "attention" ? "Nothing needs a look" : "No comments"} message={tab === "attention" ? "Reported comments appear here." : "Comments appear here when app users write them."} />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((c) => (
              <li key={c.id} className="px-5 py-4 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[12.5px] text-ink-3">
                    <span className="font-medium text-ink-2">{c.authorName}</span> on{" "}
                    <Link href={`/ipos/${c.ipoId}` as never} className="hover:underline">
                      {c.ipoName}
                    </Link>{" "}
                    · {c.createdAt ? dateTime(c.createdAt) : ""}
                  </p>
                  <p className="mt-1.5 whitespace-pre-wrap break-words text-[14px]">{c.body}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    {c.status === "hidden" ? <Badge tone="amber">{c.hiddenReason === "reports" ? "Hidden by reports" : "Hidden by the team"}</Badge> : null}
                    {c.reports.map((r) => (
                      <Badge key={r.reason} tone="red">
                        {r.count} × {r.reason}
                      </Badge>
                    ))}
                  </div>
                </div>
                <CommentActions id={c.id} status={c.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
