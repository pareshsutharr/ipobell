// News headlines for the app's News screen. Pure helpers: which feeds to read, and how a feed becomes rows.
//
// We store a headline, the publisher's name, the time and the link, and nothing else: no article text and no
// images. Tapping a headline in the app opens the publisher's page. The feed is Google News search (RSS).

export interface NewsTopic {
  /** Stored in news_items.topic and used by the app to filter. */
  key: string;
  label: string;
  query: string;
}

/** The app keeps the same list (app/src/features/news/topics.ts); a test keeps the two in step. */
export const NEWS_TOPICS: NewsTopic[] = [
  { key: "ipo", label: "All IPO news", query: "IPO India" },
  { key: "sme", label: "SME IPOs", query: '"SME IPO" India' },
  { key: "manufacturing", label: "Manufacturing / Engineering", query: "(manufacturing OR engineering) IPO India" },
  { key: "infrastructure", label: "Infrastructure / EPC", query: "(infrastructure OR EPC OR construction) IPO India" },
  { key: "pharma", label: "Pharma / Healthcare", query: "(pharma OR healthcare OR hospital) IPO India" },
  { key: "financial", label: "Financial Services / NBFC", query: "(NBFC OR bank OR fintech OR insurance) IPO India" },
  { key: "it", label: "IT / Software Services", query: "(software OR technology OR SaaS) IPO India" },
  { key: "retail", label: "Retail / E-commerce", query: "(retail OR \"e-commerce\") IPO India" },
  { key: "textile", label: "Textile / Apparel", query: "(textile OR apparel OR garment) IPO India" },
  { key: "chemicals", label: "Chemicals / Specialty", query: "(chemical OR chemicals) IPO India" },
  { key: "agro", label: "Agro / Food Processing", query: "(agro OR agriculture OR \"food processing\") IPO India" },
  { key: "energy", label: "Renewable Energy", query: "(renewable OR solar OR \"green energy\") IPO India" },
  { key: "fmcg", label: "FMCG / Consumer Goods", query: "(FMCG OR \"consumer goods\") IPO India" },
];

/** How far back a feed is asked for, and how long a headline is kept. */
export const NEWS_FEED_DAYS = 3;
export const NEWS_KEEP_DAYS = 21;
export const NEWS_MAX_PER_TOPIC = 40;

export function feedUrl(topic: NewsTopic): string {
  return `https://news.google.com/rss/search?q=${encodeURIComponent(`${topic.query} when:${NEWS_FEED_DAYS}d`)}&hl=en-IN&gl=IN&ceid=IN:en`;
}

export interface NewsRow {
  guid: string;
  topic: string;
  title: string;
  source: string;
  source_url: string | null;
  url: string;
  published_at: string;
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Turn XML/HTML entities into characters. Handles text that was escaped twice (&amp;amp;). */
export function decodeEntities(s: string): string {
  let out = s;
  for (let pass = 0; pass < 2; pass++) {
    out = out.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
      if (body[0] === "#") {
        const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
      }
      return NAMED[body.toLowerCase()] ?? whole;
    });
  }
  return out;
}

function clean(s: string): string {
  return decodeEntities(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"))
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tag(item: string, name: string): string | null {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i").exec(item);
  return m ? m[1] : null;
}

/** A headline is kept only if it is about a public issue. Sector searches drift into general business news. */
const ABOUT_IPO = /\bIPOs?\b|\bDRHP\b|\bRHP\b|\blisting\b|\blists?\b|public (offer|issue)|\bGMP\b|grey market|anchor (book|investor)|\bSEBI\b|\bSME (platform|exchange)\b/i;

function httpsUrl(raw: string | null | undefined, max: number): string | null {
  if (!raw) return null;
  const s = decodeEntities(raw.trim());
  if (s.length > max || !/^https:\/\/[^\s<>"']+$/i.test(s)) return null;
  return s;
}

/**
 * Read one feed. Returns the newest headlines first, at most NEWS_MAX_PER_TOPIC, each one:
 * about an IPO, with a real https link, a publisher, and a time that is neither in the future nor too old.
 */
export function parseFeed(xml: string, topic: string, now: Date): NewsRow[] {
  const rows: NewsRow[] = [];
  const seen = new Set<string>();
  const oldest = now.getTime() - (NEWS_FEED_DAYS + 1) * 86_400_000;
  const newest = now.getTime() + 3_600_000;

  for (const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const item = m[1];
    const guid = clean(tag(item, "guid") ?? "");
    const url = httpsUrl(tag(item, "link"), 1500);
    const when = Date.parse(clean(tag(item, "pubDate") ?? ""));
    if (!guid || guid.length > 600 || seen.has(guid) || !url || !Number.isFinite(when) || when < oldest || when > newest) continue;

    const sourceTag = /<source(?:\s+url="([^"]*)")?[^>]*>([\s\S]*?)<\/source>/i.exec(item);
    let title = clean(tag(item, "title") ?? "");
    let source = sourceTag ? clean(sourceTag[2]) : "";
    // Google News titles end with " - Publisher". Take the publisher from there when the feed gives no <source>.
    const cut = title.lastIndexOf(" - ");
    if (source && title.toLowerCase().endsWith(` - ${source.toLowerCase()}`)) title = title.slice(0, title.length - source.length - 3).trim();
    else if (!source && cut > 0) {
      source = title.slice(cut + 3).trim();
      title = title.slice(0, cut).trim();
    }
    if (title.length < 12 || title.length > 300 || !source || source.length > 80 || !ABOUT_IPO.test(title)) continue;

    seen.add(guid);
    rows.push({ guid, topic, title, source, source_url: httpsUrl(sourceTag?.[1], 300), url, published_at: new Date(when).toISOString() });
  }
  return rows.sort((a, b) => (a.published_at < b.published_at ? 1 : -1)).slice(0, NEWS_MAX_PER_TOPIC);
}

/** Headlines older than this are deleted on each run. */
export function keepSince(now: Date): string {
  return new Date(now.getTime() - NEWS_KEEP_DAYS * 86_400_000).toISOString();
}
