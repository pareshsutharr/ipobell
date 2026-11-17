// The team's star rating on an insight (public.ipo_insights.rating): 1 to 5, entered by hand.
// Labels and colours match the app (app/src/features/insights/rating.ts); a test keeps the two in step.

export const RATINGS = [1, 2, 3, 4, 5] as const;
export type Rating = (typeof RATINGS)[number];

export const RATING_META: Record<Rating, { label: string; color: string }> = {
  5: { label: "Very strong", color: "#0E7A3A" },
  4: { label: "Strong", color: "#0F766E" },
  3: { label: "Average", color: "#A16207" },
  2: { label: "Weak", color: "#C2410C" },
  1: { label: "Very weak", color: "#B91C1C" },
};

/** A whole number from 1 to 5, or null. */
export function parseRating(v: unknown): Rating | null {
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5 ? (v as Rating) : null;
}
