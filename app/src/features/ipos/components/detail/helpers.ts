import * as Calendar from "expo-calendar";
import * as WebBrowser from "expo-web-browser";
import { Alert, Linking, Share } from "react-native";

import { retailMinimum } from "@/features/ipos/lots";
import type { Ipo } from "@/features/ipos/types";
import { track } from "@/lib/analytics";
import { env } from "@/lib/env";
import type { Translate } from "@/lib/i18n";
import { dateLong, dateRange, inr, pct } from "@/lib/format";
import { isWeb, webDownload } from "@/lib/webFiles";

export async function openUrl(url: string | null | undefined) {
  if (!url) return;
  const normalized = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  try {
    track("external_link", { url: normalized, host: new URL(normalized).host.replace(/^www\./, "") });
  } catch {
    // unparsable URL: still try to open it
  }
  try {
    await WebBrowser.openBrowserAsync(normalized, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN });
  } catch {
    Linking.openURL(normalized).catch(() => undefined);
  }
}

/** The IPO's page on our own website (same slugs as the app). Shared links always point here, never at the data source. */
export function ipoPageUrl(slug: string): string {
  return `${env.links.website}/ipo/${encodeURIComponent(slug)}`;
}

const boardName = (ipo: Ipo, t: Translate) => t(ipo.board === "sme" ? "home.sme" : "home.mainboard");

export function shareIpo(ipo: Ipo, t: Translate) {
  track("share", { slug: ipo.slug, name: ipo.display_name ?? ipo.name });
  const lines = [
    t("ipoDetail.shareText.title", { name: ipo.display_name ?? ipo.name, board: boardName(ipo, t) }),
    ipo.price_band ? t("ipoDetail.shareText.priceBand", { band: ipo.price_band }) : null,
    ipo.lot_size ? t(ipo.board === "sme" ? "ipoDetail.shareText.lotSme" : "ipoDetail.shareText.lot", { shares: ipo.lot_size, amount: inr(retailMinimum(ipo)?.amount ?? null) }) : null,
    t("ipoDetail.shareText.dates", { dates: dateRange(ipo.open_date, ipo.close_date), listing: ipo.listing_date ? dateLong(ipo.listing_date) : t("ipoDetail.tba") }),
    ipo.gmp !== null ? t("ipoDetail.shareText.premium", { gmp: inr(ipo.gmp), pct: pct(ipo.gmp_percent) }) : null,
    ipo.listing_price !== null ? t("ipoDetail.shareText.listed", { price: inr(ipo.listing_price), pct: pct(ipo.listing_gain_percent) }) : null,
    "",
    t("ipoDetail.shareText.track"),
    ipoPageUrl(ipo.slug),
  ].filter((l): l is string => l !== null);
  return Share.share({ message: lines.join("\n"), title: t("ipoDetail.shareText.subject", { name: ipo.name }) }).catch(() => undefined);
}

/** A calendar file (.ics) for the web app: opens in Google Calendar, Outlook or the phone's calendar. */
function icsFor(ipo: Ipo, t: Translate): string {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const text = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, (c) => `\\${c}`);
  const start = new Date(`${ipo.open_date ?? ipo.close_date}T10:00:00+05:30`);
  const end = new Date(`${ipo.close_date ?? ipo.open_date}T17:00:00+05:30`);
  const notes = [ipo.price_band ? t("ipoDetail.cal.notePrice", { band: ipo.price_band }) : null, t("ipoDetail.cal.noteAllotment", { date: dateLong(ipo.allotment_date) }), t("ipoDetail.cal.noteListing", { date: dateLong(ipo.listing_date) }), ipoPageUrl(ipo.slug)].filter(Boolean).join("\n");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Be IPO Ready//IPO dates//EN", "BEGIN:VEVENT",
    `UID:${ipo.slug}@beipoready.com`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${text(t("ipoDetail.shareText.title", { name: ipo.name, board: boardName(ipo, t) }))}`, `DESCRIPTION:${text(notes)}`,
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}

export async function addToCalendar(ipo: Ipo, t: Translate) {
  track("calendar_add", { slug: ipo.slug, name: ipo.display_name ?? ipo.name });
  const fallback = () =>
    Alert.alert(
      t("ipoDetail.cal.title", { name: ipo.name }),
      [
        t("ipoDetail.cal.opens", { date: dateLong(ipo.open_date) }),
        t("ipoDetail.cal.closes", { date: dateLong(ipo.close_date) }),
        t("ipoDetail.cal.allotment", { date: dateLong(ipo.allotment_date) }),
        t("ipoDetail.cal.listing", { date: dateLong(ipo.listing_date) }),
      ].join("\n"),
    );
  if (!ipo.open_date && !ipo.close_date) {
    Alert.alert(t("ipoDetail.cal.noDatesTitle"), t("ipoDetail.cal.noDatesBody"));
    return;
  }
  if (isWeb) {
    webDownload(icsFor(ipo, t), `${ipo.slug}-ipo-dates.ics`, "text/calendar");
    return;
  }
  try {
    const perm = await Calendar.requestCalendarPermissions(true);
    if (!perm.granted) {
      fallback();
      return;
    }
    const calendar = Calendar.getDefaultCalendarSync();
    const start = new Date(`${ipo.open_date ?? ipo.close_date}T10:00:00+05:30`);
    const end = new Date(`${ipo.close_date ?? ipo.open_date}T17:00:00+05:30`);
    await calendar.addEventWithForm({
      title: t("ipoDetail.shareText.title", { name: ipo.name, board: boardName(ipo, t) }),
      startDate: start,
      endDate: end,
      notes: [
        ipo.price_band ? t("ipoDetail.cal.notePrice", { band: ipo.price_band }) : null,
        ipo.lot_size ? t(ipo.board === "sme" ? "ipoDetail.cal.noteLotSme" : "ipoDetail.cal.noteLot", { shares: ipo.lot_size, amount: inr(retailMinimum(ipo)?.amount ?? null) }) : null,
        t("ipoDetail.cal.noteAllotment", { date: dateLong(ipo.allotment_date) }),
        t("ipoDetail.cal.noteListing", { date: dateLong(ipo.listing_date) }),
        t("ipoDetail.cal.noteAdded"),
      ]
        .filter(Boolean)
        .join("\n"),
    });
  } catch {
    fallback();
  }
}
