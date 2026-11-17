// The India map on the state-wise screen: what is printed on each state, how it is shaded, and how small
// states stay tappable. Pure; the outlines themselves are in indiaMapData.ts.
import { MAP_HEIGHT, MAP_STATES, MAP_WIDTH, type MapState } from "@/features/ipos/indiaMapData";

export { MAP_HEIGHT, MAP_STATES, MAP_WIDTH };

/** Height of the map when it is drawn this wide. */
export function mapHeightFor(width: number): number {
  return Math.round((width * MAP_HEIGHT) / MAP_WIDTH);
}

/** What is printed on a state, where (map units), and how large (1 = the normal letter size; smaller where a name only just fits). */
export type MapLabel = { kind: "name"; lines: string[]; x: number; y: number; scale: number } | { kind: "code"; text: string; x: number; y: number; scale: number } | { kind: "none" };

/** A name is tried at the normal size first, then a little smaller, so that more states carry their full name. */
const SCALES = [1, 0.88, 0.8];

const SHORT: Record<string, string> = { "Andaman and Nicobar Islands": "Andaman & Nicobar", "Jammu and Kashmir": "Jammu & Kashmir", "Dadra and Nagar Haveli and Daman and Diu": "DNH & DD" };

/** The name as printed on the map (the long official names are shortened). */
export function mapName(name: string): string {
  return SHORT[name] ?? name;
}

/**
 * What to print inside a state when the map is `width` points wide with `fontSize`-point letters: the full
 * name on one line where the state is wide enough, on two lines where it is roomy enough, the two-letter code
 * for smaller states, and nothing for the smallest (they are named in the list below the map).
 */
export function labelFor(state: MapState, width: number, fontSize: number): MapLabel {
  const perPoint = MAP_WIDTH / width; // map units in one screen point
  const name = mapName(state.name);
  const space = state.room * 2; // the widest circle that fits inside the state
  const strip = state.span * 1.05; // the widest one-line strip inside the state (letters may just touch the border, as on printed maps)
  const words = name.split(" ");
  const cut = Math.ceil(words.length / 2);
  const two = words.length > 1 ? [words.slice(0, cut).join(" "), words.slice(cut).join(" ")] : null;
  for (const scale of SCALES) {
    const letter = fontSize * scale * 0.56 * perPoint; // average letter width, in map units
    const line = fontSize * scale * 1.15 * perPoint;
    if (name.length * letter <= strip) return { kind: "name", lines: [name], x: state.tx, y: state.ty, scale };
    if (name.length * letter <= space * 1.25 && line <= space) return { kind: "name", lines: [name], x: state.x, y: state.y, scale };
    if (two && Math.max(two[0].length, two[1].length) * letter <= space * 1.3 && line * 2 <= space * 1.1) return { kind: "name", lines: two, x: state.x, y: state.y, scale };
  }
  for (const scale of [0.92, 0.8]) {
    const letter = fontSize * scale * 0.56 * perPoint;
    const line = fontSize * scale * 1.15 * perPoint;
    if (2.2 * letter <= strip) return { kind: "code", text: state.code, x: state.tx, y: state.ty, scale };
    if (2.2 * letter <= space * 1.1 && line <= space) return { kind: "code", text: state.code, x: state.x, y: state.y, scale };
  }
  return { kind: "none" };
}

/** How dark a state is drawn: 0 = no IPOs, 4 = the most. Any IPO at all gives at least 1. */
export function shadeLevel(count: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (!(count > 0) || !(max > 0)) return 0;
  const share = count / max;
  return share > 0.75 ? 4 : share > 0.5 ? 3 : share > 0.25 ? 2 : 1;
}

/** States too small to hit with a finger get an invisible round touch area of this radius (map units); 0 = not needed. */
export function touchRadius(state: MapState, width: number): number {
  const perPoint = MAP_WIDTH / width;
  const wantedPoints = 16; // a 32-point touch circle
  const [l, t, r, b] = state.box;
  const smallest = Math.min(r - l, b - t) / perPoint;
  return smallest < wantedPoints * 1.6 ? Math.round(wantedPoints * perPoint) : 0;
}

/** Small states are drawn last, so a big neighbour's outline never covers their touch area. */
export function drawOrder(states: MapState[] = MAP_STATES): MapState[] {
  return [...states].sort((a, b) => b.area - a.area);
}

/** The date one year before a day, for "IPOs in the last 12 months". */
export function oneYearBefore(day: string): string {
  const d = new Date(`${day.slice(0, 10)}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - 1);
  return d.toISOString().slice(0, 10);
}

export function findMapState(name: string | null | undefined): MapState | null {
  return MAP_STATES.find((s) => s.name === name) ?? null;
}
