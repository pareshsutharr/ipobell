// News headlines in the admin panel: reading rows and the labels of the topics.
// The topic keys are the ones the server reads feeds for (supabase/functions/_shared/news.ts).
export const NEWS_TOPIC_LABEL: Record<string, string> = {
  ipo: "All IPO news",
  sme: "SME IPOs",
  manufacturing: "Manufacturing / Engineering",
  infrastructure: "Infrastructure / EPC",
  pharma: "Pharma / Healthcare",
  financial: "Financial Services / NBFC",
  it: "IT / Software Services",
  retail: "Retail / E-commerce",
  textile: "Textile / Apparel",
  chemicals: "Chemicals / Specialty",
  agro: "Agro / Food Processing",
  energy: "Renewable Energy",
  fmcg: "FMCG / Consumer Goods",
};

export interface NewsRow {
  id: number;
  topic: string;
  topicLabel: string;
  title: string;
  source: string;
  url: string | null;
  publishedAt: string | null;
  hidden: boolean;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** One row from public.news_items. A link that is not https is not offered as a link. */
export function readNews(r: Record<string, unknown>): NewsRow {
  const topic = str(r.topic);
  const url = str(r.url);
  return {
    id: Number(r.id),
    topic,
    topicLabel: NEWS_TOPIC_LABEL[topic] ?? topic,
    title: str(r.title),
    source: str(r.source),
    url: /^https:\/\/\S+$/i.test(url) ? url : null,
    publishedAt: str(r.published_at) || null,
    hidden: r.hidden === true,
  };
}

export type NewsTab = "visible" | "hidden";

export function inNewsTab(row: NewsRow, tab: NewsTab): boolean {
  return tab === "hidden" ? row.hidden : !row.hidden;
}

/** A message a person can act on, in place of the database's own text. */
export function newsError(message: string): string {
  if (/news_items.*(schema cache|does not exist)|PGRST205|42P01/i.test(message)) return "The news table is not in the database yet. Apply migration 20261119000200_news_items.sql.";
  if (/permission denied|row-level security|42501/i.test(message)) return "You do not have permission to change headlines. Sign in again as an admin.";
  return message;
}
