// The party confetti shown inside the result box of a family member who was allotted shares: small pieces
// falling from the top of the box to the bottom, again and again. Pure: who earns it, and how each piece falls.
// The drawing is in components/ConfettiRain.tsx.

/** Allotted, fully or partly, earns the confetti. Nothing else does: not "not allotted", not a failed check. */
export function isWin(status: string | null | undefined): boolean {
  return status === "allotted" || status === "partial";
}

export function shouldCelebrate(results: { status: string }[] | null | undefined): boolean {
  return Array.isArray(results) && results.some((r) => isWin(r.status));
}

export const RAIN_PIECES = 28;
export const CONFETTI_COLORS = ["#D4A440", "#15803D", "#0F2D52", "#EF4444", "#3B82F6", "#F59E0B", "#EC4899", "#8B5CF6"];

export interface RainPiece {
  /** Where across the box it falls, 0 (left edge) to 1 (right edge). */
  x: number;
  /** How far it drifts sideways while falling, as a share of the box width (can be negative). */
  drift: number;
  color: string;
  /** Width in points; a strip is 1.6 times as tall, a dot is round. */
  size: number;
  round: boolean;
  /** Time for one fall from top to bottom. */
  durationMs: number;
  /** When its first fall starts, so the pieces do not move as one sheet. */
  delayMs: number;
  /** Turns it makes during one fall. */
  spin: number;
}

/** A small repeatable random source, so the same rain can be drawn (and tested) again. */
function rng(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** A number from a piece of text (a person's id), so each box gets its own pattern that does not change. */
export function seedOf(text: string): number {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 2147483646;
  return h;
}

/** The pieces of one box. They are spread evenly across the width, each with its own speed, start and colour. */
export function rainPieces(seed: number, count: number = RAIN_PIECES): RainPiece[] {
  const rand = rng(seed + 101);
  const out: RainPiece[] = [];
  for (let i = 0; i < count; i++) {
    const lane = (i + 0.15 + rand() * 0.7) / count; // one lane each, so the box is covered and pieces do not pile up
    const durationMs = 2600 + Math.round(rand() * 2200);
    out.push({
      x: Math.min(0.97, Math.max(0.03, lane)),
      drift: (rand() - 0.5) * 0.12,
      color: CONFETTI_COLORS[Math.floor(rand() * CONFETTI_COLORS.length)],
      size: 4 + Math.round(rand() * 3),
      round: rand() < 0.35,
      durationMs,
      delayMs: Math.round(rand() * durationMs),
      spin: (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 1.5),
    });
  }
  return out;
}
