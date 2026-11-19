import Link from "next/link";

import { PostActions } from "@/components/forum/PostActions";
import { Badge, Card, EmptyState, ErrorBanner, PageHeader } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { forumError, inForumTab, mergePosts, readPost, type ForumTab, type ReportRow } from "@/lib/forum";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Forum" };
export const dynamic = "force-dynamic";

const TABS: { key: ForumTab; label: string }[] = [
  { key: "attention", label: "Needs a look" },
  { key: "all", label: "All" },
  { key: "hidden", label: "Hidden" },
];

export default async function ForumPage({ searchParams }: PageProps<"/forum">) {
  const sp = await searchParams;
  const tab: ForumTab = sp.show === "all" || sp.show === "hidden" ? sp.show : "attention";
  const supabase = await supabaseServer();
  const [topicsRes, repliesRes, reportsRes] = await Promise.all([
    supabase.from("forum_topics").select("id, category, title, body, author_name, status, hidden_reason, created_at").order("created_at", { ascending: false }).limit(300),
    supabase.from("forum_replies").select("id, body, author_name, status, hidden_reason, created_at, topic:forum_topics(title, category)").order("created_at", { ascending: false }).limit(400),
    supabase.from("forum_reports").select("post_kind, post_id, reason").limit(2000),
  ]);
  const reports = (reportsRes.data ?? []) as ReportRow[];
  const all = mergePosts(
    ((topicsRes.data ?? []) as Record<string, unknown>[]).map((r) => readPost("topic", r, reports)),
    ((repliesRes.data ?? []) as Record<string, unknown>[]).map((r) => readPost("reply", r, reports)),
  );
  const rows = all.filter((p) => inForumTab(p, tab));
  const count = (t: ForumTab) => all.filter((p) => inForumTab(p, t)).length;
  const error = topicsRes.error ?? repliesRes.error ?? reportsRes.error;

  return (
    <>
      <PageHeader title="Forum" subtitle="Topics and replies app users wrote in the forum. Hide or delete what breaks the rules: spam, paid tips, abuse, or false claims about a company. The text of a post cannot be edited." />
      <ErrorBanner message={error ? forumError(error.message) : null} />
      <div className="flex gap-2 mb-4">
        {TABS.map((t) => (
          <Link key={t.key} href={`/forum?show=${t.key}` as never} className={`h-9 px-4 inline-flex items-center rounded-[10px] text-[13px] border ${tab === t.key ? "bg-navy text-white border-navy" : "bg-white text-ink-2 border-line-strong hover:border-ink-3"}`}>
            {t.label} · {count(t.key)}
          </Link>
        ))}
      </div>
      <p className="text-ink-3 text-[13px] mb-4">A post reported by three different people is hidden automatically and waits here. “Put back” makes it visible again and it will not be hidden by reports a second time. Deleting a topic deletes its replies.</p>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState title={tab === "attention" ? "Nothing needs a look" : "No posts"} message={tab === "attention" ? "Reported posts appear here." : "Posts appear here when app users write them."} />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((p) => (
              <li key={`${p.kind}-${p.id}`} className="px-5 py-4 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[12.5px] text-ink-3">
                    <span className="font-medium text-ink-2">{p.authorName}</span> {p.kind === "topic" ? "started" : "replied in"} <span className="text-ink-2">{p.topicTitle}</span> · {p.createdAt ? dateTime(p.createdAt) : ""}
                  </p>
                  <p className="mt-1.5 whitespace-pre-wrap break-words text-[14px]">{p.body}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <Badge>{p.kind === "topic" ? "Topic" : "Reply"}</Badge>
                    <Badge>{p.category}</Badge>
                    {p.status === "hidden" ? <Badge tone="amber">{p.hiddenReason === "reports" ? "Hidden by reports" : "Hidden by the team"}</Badge> : null}
                    {p.reports.map((r) => (
                      <Badge key={r.reason} tone="red">
                        {r.count} × {r.reason}
                      </Badge>
                    ))}
                  </div>
                </div>
                <PostActions kind={p.kind} id={p.id} status={p.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
