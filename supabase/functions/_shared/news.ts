// News headlines for the app's News screen. Pure helpers: which feeds to read, and how a feed becomes rows.
//
// We store a headline, the publisher's name, the time, the link and the address of the picture the publisher
// put in its own feed. No article text is stored and no picture is copied: the app shows the publisher's picture
// from the publisher's server, and tapping a headline opens the publisher's page inside the app.
//
// Three kinds of feed: Google News search (one per topic, no pictures), publishers' own RSS feeds (with pictures),
// and YouTube channel feeds for videos (the channels are listed in app_settings['news'].youtube_channels).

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
  image_url: string | null;
  kind: "article" | "video";
  video_id: string | null;
  /** The short summary the publisher wrote for its own feed. Never the article itself. */
  summary: string | null;
}

export const SUMMARY_MAX = 500;

/** The publisher's own summary of an item, as plain text and cut at a word. Nothing if it only repeats the headline. */
export function itemSummary(raw: string | null, title: string): string | null {
  if (!raw) return null;
  let text = clean(decodeEntities(raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")));
  if (text.length > SUMMARY_MAX) {
    const cut = text.slice(0, SUMMARY_MAX);
    text = `${cut.slice(0, Math.max(cut.lastIndexOf(" "), SUMMARY_MAX - 80)).replace(/[\s,;:.]+$/, "")}…`;
  }
  const same = (a: string) => a.toLowerCase().replace(/[^a-z0-9]+/g, "");
  if (text.length < 40 || same(text) === same(title) || /^https?:\/\//i.test(text)) return null;
  return text;
}

/** Publishers' own feeds. Their items carry a picture and a direct link to the article. */
export interface PublisherFeed {
  source: string;
  source_url: string;
  url: string;
}
export const PUBLISHER_FEEDS: PublisherFeed[] = [
  { source: "The Economic Times", source_url: "https://economictimes.indiatimes.com", url: "https://economictimes.indiatimes.com/markets/ipos/fpos/rssfeeds/14655708.cms" },
  { source: "Mint", source_url: "https://www.livemint.com", url: "https://www.livemint.com/rss/markets" },
  { source: "Business Standard", source_url: "https://www.business-standard.com", url: "https://www.business-standard.com/rss/markets-106.rss" },
  { source: "BusinessLine", source_url: "https://www.thehindubusinessline.com", url: "https://www.thehindubusinessline.com/markets/feeder/default.rss" },
  { source: "CNBC-TV18", source_url: "https://www.cnbctv18.com", url: "https://www.cnbctv18.com/commonfeeds/v1/cne/rss/market.xml" },
  { source: "News18", source_url: "https://www.news18.com", url: "https://www.news18.com/commonfeeds/v1/eng/rss/business.xml" },
  { source: "Mint", source_url: "https://www.livemint.com", url: "https://www.livemint.com/rss/companies" },
];

/**
 * Words that place a story under a sector or under SME IPOs. A publisher's IPO story is shown under "All IPO news"
 * and also under every topic whose words appear in its headline or summary, so those topics get pictures too.
 */
const TOPIC_WORDS: Record<string, RegExp> = {
  sme: /\bSME\b|NSE Emerge|BSE SME/i,
  manufacturing: /manufactur|engineering|industrial|machinery|auto (?:parts|components?)|\bsteel\b|forging|castings?\b|\bcables?\b|\bpipes?\b|precision/i,
  infrastructure: /infrastructure|\bEPC\b|construction|highways?|\broads?\b|real estate|realty|\bcement\b|\bports?\b/i,
  pharma: /pharma|healthcare|hospitals?\b|diagnostic|medical|biotech|\bdrugs?\b|life ?sciences?/i,
  financial: /\bNBFCs?\b|\bbanks?\b|fintech|insurance|\blenders?\b|housing finance|microfinance|broking|brokerage|asset management|\bAMC\b|payments? (?:bank|firm|company)/i,
  it: /software|\bIT (?:firm|company|services|major)\b|technology|\bSaaS\b|\bAI\b|data cent(?:er|re)s?|\bcloud\b|cyber ?security/i,
  retail: /\bretail(?:er|ers)?\b(?! investors?| category| portion| quota| subscription| applicants?| bidders?| demand| participation)|e-?commerce|quick commerce|marketplace|jewell?ery|\bstores\b/i,
  textile: /textiles?\b|apparel|garments?\b|\bfabrics?\b|\byarn\b/i,
  chemicals: /chemicals?\b|agrochem|fertili[sz]ers?|\bpaints?\b|polymers?/i,
  agro: /\bagro|agri(?:culture|tech|business)?\b|food processing|\bfoods?\b|dairy|edible oil|\bsugar\b|\bseeds?\b/i,
  energy: /renewables?\b|\bsolar\b|wind (?:energy|power)|green (?:energy|hydrogen|power)|clean energy|\bEVs?\b|batter(?:y|ies)/i,
  fmcg: /\bFMCG\b|consumer (?:goods|products|brands?)|personal care|beverages?\b|\bsnacks?\b|packaged/i,
};

/** The extra topics a story belongs under, from the words in its headline and summary. */
export function topicsFor(title: string, summary: string | null): string[] {
  const text = `${title} ${summary ?? ""}`;
  return Object.keys(TOPIC_WORDS).filter((key) => TOPIC_WORDS[key].test(text));
}

/** Each story once more under every sector (or SME) it belongs to. The originals are returned first. */
export function withSectorCopies(rows: NewsRow[]): NewsRow[] {
  const copies: NewsRow[] = [];
  for (const r of rows) for (const topic of topicsFor(r.title, r.summary)) if (topic !== r.topic) copies.push({ ...r, topic });
  return [...rows, ...copies];
}

export const VIDEO_TOPIC = "videos";
export const VIDEO_FEED_DAYS = 14;

/** A YouTube channel whose videos are shown. `all` shows every video; otherwise only those about a public issue. */
export interface VideoChannel {
  id: string;
  name: string;
  all: boolean;
}

/** The channels saved in app_settings['news'].youtube_channels. Anything that is not a real channel id is dropped. */
export function readChannels(setting: unknown): VideoChannel[] {
  const list = (setting as { youtube_channels?: unknown } | null | undefined)?.youtube_channels;
  if (!Array.isArray(list)) return [];
  const out: VideoChannel[] = [];
  for (const raw of list) {
    const c = (raw ?? {}) as Record<string, unknown>;
    const id = typeof c.id === "string" ? c.id.trim() : "";
    const name = typeof c.name === "string" ? c.name.trim().slice(0, 80) : "";
    if (/^UC[A-Za-z0-9_-]{22}$/.test(id) && name && !out.some((o) => o.id === id)) out.push({ id, name, all: c.all === true });
  }
  return out.slice(0, 10);
}

export function channelFeedUrl(channel: VideoChannel): string {
  return `https://www.youtube.com/feeds/videos.xml?channel_id=${channel.id}`;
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
  const s = decodeEntities(raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim());
  if (s.length > max || !/^https:\/\/[^\s<>"']+$/i.test(s)) return null;
  return s;
}

/** The picture a publisher put on an item of its feed, if it is a plain https address. */
function itemImage(item: string): string | null {
  const m = /<(?:media:content|media:thumbnail|enclosure)\b[^>]*\burl="([^"]+)"[^>]*>/i.exec(item);
  if (!m) return null;
  const whole = m[0];
  if (/\b(?:medium|type)="(?!image)[^"]*"/i.test(whole)) return null; // an audio or video enclosure is not a picture
  return httpsUrl(m[1], 600);
}

/**
 * Read one feed. Returns the newest headlines first, at most NEWS_MAX_PER_TOPIC, each one:
 * about an IPO, with a real https link, a publisher, and a time that is neither in the future nor too old.
 * `publisher` is given for a publisher's own feed, whose items do not name their source.
 */
export function parseFeed(xml: string, topic: string, now: Date, publisher?: { source: string; source_url: string }): NewsRow[] {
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

    const sourceTag = publisher ? null : /<source(?:\s+url="([^"]*)")?[^>]*>([\s\S]*?)<\/source>/i.exec(item);
    let title = clean(tag(item, "title") ?? "");
    let source = publisher ? publisher.source : sourceTag ? clean(sourceTag[2]) : "";
    // Google News titles end with " - Publisher". Take the publisher from there when the feed gives no <source>.
    const cut = title.lastIndexOf(" - ");
    if (source && title.toLowerCase().endsWith(` - ${source.toLowerCase()}`)) title = title.slice(0, title.length - source.length - 3).trim();
    else if (!source && cut > 0) {
      source = title.slice(cut + 3).trim();
      title = title.slice(0, cut).trim();
    }
    if (title.length < 12 || title.length > 300 || !source || source.length > 80 || !ABOUT_IPO.test(title)) continue;

    seen.add(guid);
    rows.push({ guid, topic, title, source, source_url: publisher ? publisher.source_url : httpsUrl(sourceTag?.[1], 300), url, published_at: new Date(when).toISOString(), image_url: itemImage(item), kind: "article", video_id: null, summary: publisher ? itemSummary(tag(item, "description"), title) : null });
  }
  return rows.sort((a, b) => (a.published_at < b.published_at ? 1 : -1)).slice(0, NEWS_MAX_PER_TOPIC);
}

/**
 * Read one YouTube channel feed (Atom). Each video becomes a row under the "videos" topic: its title, the channel's
 * name, the watch link and YouTube's own thumbnail address. Nothing of the video itself is stored.
 */
export function parseChannelFeed(xml: string, channel: VideoChannel, now: Date): NewsRow[] {
  const rows: NewsRow[] = [];
  const oldest = now.getTime() - VIDEO_FEED_DAYS * 86_400_000;
  const newest = now.getTime() + 3_600_000;
  for (const m of xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)) {
    const entry = m[1];
    const id = clean(tag(entry, "yt:videoId") ?? "");
    const title = clean(tag(entry, "title") ?? "");
    const when = Date.parse(clean(tag(entry, "published") ?? ""));
    if (!/^[A-Za-z0-9_-]{11}$/.test(id) || rows.some((r) => r.video_id === id)) continue;
    if (!Number.isFinite(when) || when < oldest || when > newest) continue;
    if (title.length < 12 || title.length > 300) continue;
    if (!channel.all && !ABOUT_IPO.test(title)) continue;
    rows.push({ guid: `yt:${id}`, topic: VIDEO_TOPIC, title, source: channel.name, source_url: `https://www.youtube.com/channel/${channel.id}`, url: `https://www.youtube.com/watch?v=${id}`, published_at: new Date(when).toISOString(), image_url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, kind: "video", video_id: id, summary: null });
  }
  return rows.sort((a, b) => (a.published_at < b.published_at ? 1 : -1)).slice(0, NEWS_MAX_PER_TOPIC);
}

/** Headlines older than this are deleted on each run. */
export function keepSince(now: Date): string {
  return new Date(now.getTime() - NEWS_KEEP_DAYS * 86_400_000).toISOString();
}

// ---------------------------------------------------------------------------------------------------------
// News alerts ("My news"): a person follows some topics and is told when new stories arrive on them.
// ---------------------------------------------------------------------------------------------------------

/** No alert is sent at night (India time), and one person gets at most one alert in this many hours. */
export const NEWS_QUIET_FROM_HOUR = 22;
export const NEWS_QUIET_UNTIL_HOUR = 8;
export const NEWS_ALERT_GAP_HOURS = 3;

export function isQuietHour(now: Date): boolean {
  const hour = new Date(now.getTime() + 330 * 60_000).getUTCHours(); // India time
  return hour >= NEWS_QUIET_FROM_HOUR || hour < NEWS_QUIET_UNTIL_HOUR;
}

export interface NewsPreference {
  user_id: string;
  topics: string[];
  last_notified_at: string | null;
}

export interface StoredStory {
  topic: string;
  title: string;
  kind: string;
  created_at: string;
}

export interface NewsAlert {
  title: string;
  body: string;
  count: number;
  /** Changes at most once per gap, so the same alert cannot be sent twice. */
  dedupeKey: string;
}

const LABEL: Record<string, string> = { ...Object.fromEntries(NEWS_TOPICS.map((t) => [t.key, t.label])), ipo: "IPO news", videos: "IPO videos" };
const storyKey = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * The alert one person should get now, or null: no alert at night, none within the gap since their last one,
 * and none unless a story on one of their topics was stored since then. A story carried under several topics
 * (or by several publishers with the same headline) is counted once.
 */
export function newsAlertFor(pref: NewsPreference, stories: StoredStory[], now: Date): NewsAlert | null {
  if (isQuietHour(now) || !pref.topics.length) return null;
  const gap = NEWS_ALERT_GAP_HOURS * 3_600_000;
  const last = pref.last_notified_at ? Date.parse(pref.last_notified_at) : NaN;
  if (Number.isFinite(last) && now.getTime() - last < gap) return null;
  const since = Math.max(Number.isFinite(last) ? last : 0, now.getTime() - gap);
  const follows = new Set(pref.topics);

  const seen = new Map<string, StoredStory>();
  const topics: string[] = [];
  for (const s of [...stories].sort((a, b) => (a.created_at < b.created_at ? 1 : -1))) {
    if (!follows.has(s.topic) || Date.parse(s.created_at) <= since) continue;
    if (!topics.includes(s.topic)) topics.push(s.topic);
    const k = storyKey(s.title);
    if (!seen.has(k)) seen.set(k, s);
  }
  const count = seen.size;
  if (count === 0) return null;

  const first = [...seen.values()][0];
  const named = topics.slice(0, 2).map((t) => LABEL[t] ?? t).join(", ") + (topics.length > 2 ? ` +${topics.length - 2}` : "");
  const headline = first.title.length > 140 ? `${first.title.slice(0, 137).trimEnd()}…` : first.title;
  return {
    title: count === 1 ? `New in ${named}` : `${count} new stories: ${named}`,
    body: count === 1 ? headline : `${headline}  ·  and ${count - 1} more`,
    count,
    dedupeKey: `news:${pref.user_id}:${Math.floor(now.getTime() / gap)}`,
  };
}
