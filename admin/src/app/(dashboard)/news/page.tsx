import Link from "next/link";

import { NewsActions } from "@/components/news/NewsActions";
import { Badge, Card, EmptyState, ErrorBanner, PageHeader } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { inNewsTab, newsError, readNews, type NewsTab } from "@/lib/news";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "News" };
export const dynamic = "force-dynamic";

const TABS: { key: NewsTab; label: string }[] = [
  { key: "visible", label: "Shown in the app" },
  { key: "hidden", label: "Hidden" },
];

export default async function NewsPage({ searchParams }: PageProps<"/news">) {
  const sp = await searchParams;
  const tab: NewsTab = sp.show === "hidden" ? "hidden" : "visible";
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("news_items").select("id, topic, title, source, url, published_at, hidden").order("published_at", { ascending: false }).limit(400);
  const all = ((data ?? []) as Record<string, unknown>[]).map(readNews);
  const rows = all.filter((r) => inNewsTab(r, tab));
  const count = (t: NewsTab) => all.filter((r) => inNewsTab(r, t)).length;

  return (
    <>
      <PageHeader title="News" subtitle="IPO headlines the app collects automatically from Google News, every 3 hours. The latest 400; each is kept for 21 days. Hide a headline to remove it from the app. Headlines and links cannot be edited." />
      <ErrorBanner message={error ? newsError(error.message) : null} />
      <div className="flex gap-2 mb-4">
        {TABS.map((t) => (
          <Link key={t.key} href={`/news?show=${t.key}` as never} className={`h-9 px-4 inline-flex items-center rounded-[10px] text-[13px] border ${tab === t.key ? "bg-navy text-white border-navy" : "bg-white text-ink-2 border-line-strong hover:border-ink-3"}`}>
            {t.label} · {count(t.key)}
          </Link>
        ))}
      </div>
      <p className="text-ink-3 text-[13px] mb-4">The same story can appear under more than one topic; hide it in each topic where it shows. To stop new headlines altogether, set the “news” setting to disabled in the database.</p>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState title={tab === "hidden" ? "Nothing is hidden" : "No headlines yet"} message={tab === "hidden" ? "Headlines you hide appear here." : "Headlines appear here after the next automatic run."} />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="px-5 py-3.5 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[14px] break-words">
                    {r.url ? (
                      <a href={r.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                        {r.title}
                      </a>
                    ) : (
                      r.title
                    )}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[12.5px] text-ink-3">
                    <span className="font-medium text-ink-2">{r.source}</span>
                    <span>{r.publishedAt ? dateTime(r.publishedAt) : ""}</span>
                    <Badge>{r.topicLabel}</Badge>
                  </div>
                </div>
                <NewsActions id={r.id} hidden={r.hidden} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
