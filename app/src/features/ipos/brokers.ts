// "Apply through your broker" (plan step 5.4, simple version): a list of brokers; tapping one opens the broker's
// own app if it is on the phone, otherwise the broker's IPO page on the web. Pure data and decisions here;
// brokerOpen.ts does the opening.
//
// Be IPO Ready is not a broker and places no orders. Growth Avenues is the preferred broker (owner's decision,
// 23 Nov 2026): it is always shown first with a "Most preferred" label, and the note on the page says so. The
// other brokers are in A to Z order so that no position among them means anything. Package names and web pages were checked on
// 16 Nov 2026 (Play Store listing and page both answering); a wrong or changed one just falls back to the website.
import { english } from "@/features/ipos/countdownText";
import type { Translate } from "@/lib/i18n";

export interface Broker {
  id: string;
  name: string;
  /** Android package of the broker's trading app. null = no app is opened, only the website. */
  androidPackage: string | null;
  /** The broker's IPO page (or sign-in page). Always https. */
  webUrl: string;
  /** The broker Be IPO Ready prefers: shown first and labelled. At most one. */
  preferred?: boolean;
}

const LIST: Broker[] = [
  { id: "5paisa", name: "5paisa", androidPackage: "com.fivepaisa.trade", webUrl: "https://www.5paisa.com/ipo" },
  { id: "angel-one", name: "Angel One", androidPackage: "com.msf.angelmobile", webUrl: "https://www.angelone.in/ipo" },
  { id: "dhan", name: "Dhan", androidPackage: "com.dhan.live", webUrl: "https://dhan.co/ipo/" },
  { id: "groww", name: "Groww", androidPackage: "com.nextbillion.groww", webUrl: "https://groww.in/ipo" },
  // Added 23 Nov 2026: app "Growth Avenues" (GA Wealth) on Google Play, IPO page on its own site.
  { id: "growth-avenues", name: "Growth Avenues", androidPackage: "com.gawealth", webUrl: "https://www.growthavenues.in/ipo", preferred: true },
  { id: "hdfc-sky", name: "HDFC SKY", androidPackage: "com.cloudtradetech.sky", webUrl: "https://hdfcsky.com/ipo" },
  // The Play Store id of ICICI Direct's trading app could not be confirmed, so only the website is opened.
  { id: "icici-direct", name: "ICICI Direct", androidPackage: null, webUrl: "https://www.icicidirect.com/ipo" },
  { id: "kotak-neo", name: "Kotak Neo", androidPackage: "com.kotak.neo", webUrl: "https://www.kotaksecurities.com/ipo/" },
  { id: "paytm-money", name: "Paytm Money", androidPackage: "com.paytmmoney", webUrl: "https://www.paytmmoney.com/ipo" },
  { id: "upstox", name: "Upstox", androidPackage: "in.upstox.app", webUrl: "https://upstox.com/ipo/" },
  { id: "zerodha", name: "Zerodha", androidPackage: "com.zerodha.kite3", webUrl: "https://console.zerodha.com/portfolio/ipo" },
];

/** The preferred broker first, then A to Z by name (ignoring case); the order of the rest carries no meaning. */
export const BROKERS: Broker[] = [...LIST].sort((a, b) => Number(!!b.preferred) - Number(!!a.preferred) || a.name.localeCompare(b.name, "en", { sensitivity: "base" }));

export const PREFERRED_LABEL = "Most preferred";

/** Packages the Android build must be allowed to see (app.config.ts → manifestQueries). */
export const BROKER_PACKAGES: string[] = BROKERS.map((b) => b.androidPackage).filter((p): p is string => p !== null);

export const BROKERS_TITLE = "Invest through your broker";
export const BROKERS_NOTE =
  "Be IPO Ready is not a broker and does not place orders. Growth Avenues is shown first because it is the broker Be IPO Ready prefers. You can pick any broker you already have an account with: we open their app if it is on this phone, otherwise their website, and you apply there. We remember the broker you pick on this phone and show it as your broker. The other brokers are in A to Z order; we have no arrangement with them and are not paid by them.";

/** The same wording in the person's language. The English text is the constants above. */
export function preferredLabel(t: Translate = english): string {
  return t("ipoList.brokers.preferred");
}
export function brokersTitle(t: Translate = english): string {
  return t("ipoList.brokers.title");
}
export function brokersNote(t: Translate = english): string {
  return t("ipoList.brokers.note");
}

export function findBroker(id: string | null | undefined): Broker | null {
  return BROKERS.find((b) => b.id === id) ?? null;
}

/** The preferred broker first, then the person's own broker, then everyone else A to Z. */
export function orderBrokers(savedId: string | null | undefined): Broker[] {
  const saved = findBroker(savedId);
  if (!saved || saved.preferred) return BROKERS;
  return [...BROKERS.filter((b) => b.preferred), saved, ...BROKERS.filter((b) => !b.preferred && b.id !== saved.id)];
}

/** The label of the invest button: it names the saved broker, so the person knows where the tap goes. */
export function investLabel(saved: Broker | null, t: Translate = english): string {
  return saved ? `${t("card.investNow")} · ${saved.name}` : t("card.investNow");
}

const IST = "+05:30";
const day = (d: unknown): string | null => (typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : null);

/**
 * Whether bids can be placed right now, so the invest button is shown: the issue is open and its last day's
 * 5 pm cut-off has not passed; or the feed still says "upcoming" on the opening day after 10 am.
 * (Usual exchange timings, India time; the feed gives dates only.)
 */
export function canInvestNow(ipo: { status: string; open_date: string | null; close_date: string | null; dates_tba?: boolean | null }, nowMs: number): boolean {
  const close = day(ipo.close_date);
  const beforeClose = close === null || nowMs < Date.parse(`${close}T17:00:00${IST}`);
  if (ipo.status === "open") return beforeClose;
  if (ipo.status === "upcoming" && !ipo.dates_tba) {
    const open = day(ipo.open_date);
    return open !== null && nowMs >= Date.parse(`${open}T10:00:00${IST}`) && close !== null && beforeClose;
  }
  return false;
}

/** One or two letters to show when the broker's app icon is not available. */
export function monogram(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  const first = words[0];
  if (words.length === 1) return first.slice(0, 2).toUpperCase();
  return (first[0] + words[1][0]).toUpperCase();
}

export type OpenStep = { kind: "app"; packageName: string } | { kind: "web"; url: string };

/** What to try, in order. The app is tried only on Android and only when its package is known. */
export function openSteps(broker: Broker, platform: string): OpenStep[] {
  const steps: OpenStep[] = [];
  if (platform === "android" && broker.androidPackage) steps.push({ kind: "app", packageName: broker.androidPackage });
  steps.push({ kind: "web", url: broker.webUrl });
  return steps;
}

export interface Openers {
  /** Opens the app; throws when it is not installed (or cannot be opened). */
  app: (packageName: string) => void | Promise<void>;
  /** Opens the web page; throws when nothing can open it. */
  web: (url: string) => void | Promise<void>;
}

/** Try each step until one works. Returns how the broker was opened, or "failed". */
export async function openBroker(broker: Broker, platform: string, openers: Openers): Promise<"app" | "web" | "failed"> {
  for (const step of openSteps(broker, platform)) {
    try {
      if (step.kind === "app") await openers.app(step.packageName);
      else await openers.web(step.url);
      return step.kind;
    } catch {
      // not installed, or no browser: try the next step
    }
  }
  return "failed";
}
