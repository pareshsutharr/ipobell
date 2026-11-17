// The party-popper burst shown when a family member is allotted shares. Pure: which results earn it, and
// where each piece of confetti flies. The drawing is in components/Celebration.tsx.

/** Allotted, fully or partly, earns a celebration. Nothing else does: not "not allotted", not a failed check. */
export function isWin(status: string | null | undefined): boolean {
  return status === "allotted" || status === "partial";
}

export function shouldCelebrate(results: { status: string }[] | null | undefined): boolean {
  return Array.isArray(results) && results.some((r) => isWin(r.status));
}

export const BURSTS = 2;
export const PIECES_PER_BURST = 40;
/** The second "boom" follows the first by this long. */
export const BURST_GAP_MS = 550;
export const PIECE_FLIGHT_MS = 1400;
export const CONFETTI_COLORS = ["#D4A440", "#15803D", "#0F2D52", "#EF4444", "#3B82F6", "#F59E0B", "#EC4899", "#8B5CF6"];

export interface Piece {
  /** Where it starts: a popper at the bottom-left or bottom-right corner. */
  fromX: number;
  fromY: number;
  /** The top of its arc, and where it lands. */
  peakX: number;
  peakY: number;
  endX: number;
  endY: number;
  color: string;
  size: number;
  /** Turns it makes while flying. */
  spin: number;
  round: boolean;
  delayMs: number;
}

/** A small repeatable random source, so the same burst can be drawn (and tested) again. */
function rng(seed: number): () => number {
  let s = (Math.floor(seed) % 2147483646) + 1;
  return () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * The pieces of one burst on a screen of this size. Even bursts come from the left corner, odd from the right,
 * so two bursts cross in the middle. Every piece starts at the bottom, rises, and falls back inside the screen.
 */
export function burstPieces(burst: number, width: number, height: number, count: number = PIECES_PER_BURST): Piece[] {
  const w = Math.max(200, width);
  const h = Math.max(300, height);
  const fromLeft = burst % 2 === 0;
  const rand = rng(burst * 7919 + 13);
  const out: Piece[] = [];
  for (let i = 0; i < count; i++) {
    const reach = 0.25 + rand() * 0.7; // how far across the screen it travels
    const lift = 0.45 + rand() * 0.45; // how high it rises
    const fromX = fromLeft ? 0 : w;
    const peakX = fromLeft ? w * reach * 0.75 : w - w * reach * 0.75;
    const endX = fromLeft ? w * reach : w - w * reach;
    out.push({
      fromX,
      fromY: h,
      peakX,
      peakY: h - h * lift,
      endX: Math.min(w - 8, Math.max(8, endX)),
      endY: h - h * lift * (0.25 + rand() * 0.35),
      color: CONFETTI_COLORS[Math.floor(rand() * CONFETTI_COLORS.length)],
      size: 7 + Math.round(rand() * 7),
      spin: (rand() < 0.5 ? -1 : 1) * (1 + rand() * 3),
      round: rand() < 0.35,
      delayMs: Math.round(rand() * 120),
    });
  }
  return out;
}

/** How long the whole celebration is on screen. */
export function celebrationMs(): number {
  return (BURSTS - 1) * BURST_GAP_MS + PIECE_FLIGHT_MS + 200;
}
