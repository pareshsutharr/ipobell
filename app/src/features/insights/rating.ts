// The team's star rating on an insight: 1 to 5, entered by hand in the admin panel. Nothing here calculates a
// rating. Wording is kept to a plain description; it never tells anyone to apply or not to apply.

export type Rating = 1 | 2 | 3 | 4 | 5;

export const RATING_TITLE = "Be IPO Ready rating";
export const RATING_MAX = 5;

/** A whole number from 1 to 5, or null. Anything else (text, 0, 4.5, 6) is treated as "not rated". */
export function parseRating(v: unknown): Rating | null {
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= RATING_MAX ? (v as Rating) : null;
}

export interface RatingMeta {
  label: string;
  /** Box colour with white text on it (light and dark screens). */
  solid: string;
  /** A darker shade of the same colour, for the badge inside the box. */
  deep: string;
  /** Star and text colour on a light surface. */
  ink: string;
  /** Star and text colour on a dark surface. */
  bright: string;
}

const META: Record<Rating, RatingMeta> = {
  5: { label: "Very strong", solid: "#0E7A3A", deep: "#0A5C2B", ink: "#0E7A3A", bright: "#4ADE80" },
  4: { label: "Strong", solid: "#0F766E", deep: "#0B5750", ink: "#0F766E", bright: "#5EEAD4" },
  3: { label: "Average", solid: "#A16207", deep: "#7C4A03", ink: "#A16207", bright: "#F2D27A" },
  2: { label: "Weak", solid: "#C2410C", deep: "#96310A", ink: "#C2410C", bright: "#FDBA74" },
  1: { label: "Very weak", solid: "#B91C1C", deep: "#8E1515", ink: "#B91C1C", bright: "#F87171" },
};

export function ratingMeta(r: Rating): RatingMeta {
  return META[r];
}

/** Five entries, true = a filled star. */
export function starFill(r: Rating): boolean[] {
  return Array.from({ length: RATING_MAX }, (_, i) => i < r);
}

/** "4 / 5" */
export function ratingScore(r: Rating): string {
  return `${r} / ${RATING_MAX}`;
}

/** What a screen reader says. */
export function ratingSpoken(r: Rating): string {
  return `${RATING_TITLE}: ${r} out of ${RATING_MAX} stars, ${META[r].label.toLowerCase()}`;
}

/** Whether the stars may be shown: always in the business view; in the investor view only if the team allowed it. */
export function ratingVisible(rating: unknown, business: boolean, showToInvestors: unknown): Rating | null {
  const r = parseRating(rating);
  if (!r) return null;
  return business || showToInvestors === true ? r : null;
}
