// The colour of the strip across the top of an IPO box. One colour per stage, the same on the Investor and the
// Business side, so a colour always means the same thing:
//   blue    upcoming: bidding has not opened yet
//   green   open: more than a day of bidding left
//   orange  closing: bidding closes within a day
//   red     last hour of bidding
//   grey    bidding has closed (same day)
//   violet  allotment is coming or is today
//   teal    listing is coming or is today
// The strip is calm on purpose: a pale wash of the colour with the words in the colour itself, not a solid block.
// Pure, so it can be tested.
import type { Countdown } from "@/features/ipos/countdown";

export type StageKey = "upcoming" | "open" | "closing" | "lastHour" | "biddingClosed" | "allotment" | "listing";

export interface StageColors {
  stage: StageKey;
  /** Pale wash behind the words. */
  bg: string;
  /** The words and the icon. */
  ink: string;
}

const HOUR = 60 * 60 * 1000;
/** Bidding that closes within this many hours is "closing" (orange) rather than "open" (green). */
export const CLOSING_HOURS = 24;
/** The last stretch, shown in red. */
export const LAST_HOURS = 1;

/** Each stage's colour: `color` is used on light screens, `bright` on dark ones. */
export const STAGE_COLORS: Record<StageKey, { color: string; bright: string }> = {
  upcoming: { color: "#1D4ED8", bright: "#7FB0FF" },
  open: { color: "#15803D", bright: "#4ADE80" },
  closing: { color: "#C2500A", bright: "#FDA35B" },
  lastHour: { color: "#B91C1C", bright: "#F87171" },
  biddingClosed: { color: "#4B5568", bright: "#A3B0C8" },
  allotment: { color: "#6D28D9", bright: "#B79CFF" },
  listing: { color: "#0F766E", bright: "#2DD4BF" },
};

function wash(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

export function countdownStage(c: Pick<Countdown, "kind" | "code" | "leftMs">): StageKey {
  if (c.kind === "opens") return "upcoming";
  if (c.kind === "allotment") return "allotment";
  if (c.kind === "lists") return "listing";
  if (c.code === "biddingClosed") return "biddingClosed";
  const left = c.leftMs ?? 0;
  if (left <= LAST_HOURS * HOUR) return "lastHour";
  if (left <= CLOSING_HOURS * HOUR) return "closing";
  return "open";
}

export function countdownColors(c: Pick<Countdown, "kind" | "code" | "leftMs">, dark = false): StageColors {
  const stage = countdownStage(c);
  const ink = dark ? STAGE_COLORS[stage].bright : STAGE_COLORS[stage].color;
  return { stage, bg: wash(ink, dark ? 0.16 : 0.1), ink };
}
