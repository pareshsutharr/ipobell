// The sector board on the "IPOs by sector" screen: one block per sector, sized by its number of IPOs and coloured
// by how its listed IPOs did on listing day (a market-style heat map). Pure; drawn by components/SectorBoard.tsx.

export interface Block<T> {
  item: T;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Lays items out as a "squarified" treemap: every item gets a rectangle whose area is its share of the total,
 * kept as close to square as possible so each has room for a label. Items with no value are left out.
 */
export function treemap<T>(items: T[], value: (item: T) => number, width: number, height: number): Block<T>[] {
  const rows = items.map((item) => ({ item, v: value(item) })).filter((r) => Number.isFinite(r.v) && r.v > 0).sort((a, b) => b.v - a.v);
  const total = rows.reduce((s, r) => s + r.v, 0);
  if (!(total > 0) || !(width > 0) || !(height > 0)) return [];
  const scale = (width * height) / total;
  const areas = rows.map((r) => ({ item: r.item, a: r.v * scale }));
  const out: Block<T>[] = [];
  let x = 0, y = 0, w = width, h = height, i = 0;
  // the worst (least square) shape in a strip of these areas laid along a side of this length
  const worst = (strip: number[], side: number) => {
    const sum = strip.reduce((s, a) => s + a, 0);
    const max = Math.max(...strip), min = Math.min(...strip);
    return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min));
  };
  while (i < areas.length) {
    const side = Math.min(w, h);
    const strip = [areas[i].a];
    let j = i + 1;
    while (j < areas.length && worst([...strip, areas[j].a], side) <= worst(strip, side)) strip.push(areas[j++].a);
    const sum = strip.reduce((s, a) => s + a, 0);
    const thick = sum / side; // how deep the strip is
    let offset = 0;
    for (let k = 0; k < strip.length; k++) {
      const len = strip[k] / thick;
      out.push(w >= h ? { item: areas[i + k].item, x, y: y + offset, w: thick, h: len } : { item: areas[i + k].item, x: x + offset, y, w: len, h: thick });
      offset += len;
    }
    if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
    i = j;
  }
  return out;
}

const SHORT: Record<string, string> = {
  "IT / Software Services": "IT & Software", "FMCG / Consumer Goods": "FMCG", "Pharma / Healthcare": "Pharma", "Manufacturing / Engineering": "Manufacturing",
  "Infrastructure / EPC": "Infrastructure", "Textile / Apparel": "Textile", "Financial Services / NBFC": "Finance", "Retail / E-commerce": "Retail",
  "Agro / Food Processing": "Agro & Food", "Renewable Energy": "Renewables", "Chemicals / Specialty": "Chemicals", Other: "Other",
};
const ICON: Record<string, string> = {
  "IT / Software Services": "code-slash-outline", "FMCG / Consumer Goods": "basket-outline", "Pharma / Healthcare": "medkit-outline", "Manufacturing / Engineering": "construct-outline",
  "Infrastructure / EPC": "business-outline", "Textile / Apparel": "shirt-outline", "Financial Services / NBFC": "cash-outline", "Retail / E-commerce": "cart-outline",
  "Agro / Food Processing": "leaf-outline", "Renewable Energy": "sunny-outline", "Chemicals / Specialty": "flask-outline", Other: "apps-outline",
};

/** The short name printed on a block. */
export function sectorShortName(sector: string): string {
  return SHORT[sector] ?? sector.split(" / ")[0];
}

/** The Ionicons name of a sector's picture. */
export function sectorIcon(sector: string): string {
  return ICON[sector] ?? "pie-chart-outline";
}

/** Heat of a block from the sector's average listing-day gain (percent): -2 … 4, or null when none has listed. */
export function heatLevel(avgGain: number | null | undefined): -2 | -1 | 0 | 1 | 2 | 3 | 4 | null {
  if (avgGain === null || avgGain === undefined || !Number.isFinite(avgGain)) return null;
  if (avgGain <= -10) return -2;
  if (avgGain < 0) return -1;
  if (avgGain < 5) return 0;
  if (avgGain < 10) return 1;
  if (avgGain < 15) return 2;
  if (avgGain < 20) return 3;
  return 4;
}

export interface HeatColor {
  fill: string;
  ink: string;
}

const LIGHT: Record<string, HeatColor> = {
  none: { fill: "#ECEEF1", ink: "#374151" },
  "-2": { fill: "#C8463C", ink: "#FFFFFF" }, "-1": { fill: "#F3C1BA", ink: "#5F1A14" },
  "0": { fill: "#E3F1E4", ink: "#1F4D2B" }, "1": { fill: "#C4E4C8", ink: "#1B4526" }, "2": { fill: "#93CC9D", ink: "#12361C" }, "3": { fill: "#4FA364", ink: "#FFFFFF" }, "4": { fill: "#23793F", ink: "#FFFFFF" },
};
const DARK: Record<string, HeatColor> = {
  none: { fill: "#262B35", ink: "#C9CED6" },
  "-2": { fill: "#B03A31", ink: "#FFFFFF" }, "-1": { fill: "#5A2A27", ink: "#F6D2CD" },
  "0": { fill: "#1E3325", ink: "#CFE8D3" }, "1": { fill: "#24482F", ink: "#D8F0DC" }, "2": { fill: "#2C6440", ink: "#EAF7EC" }, "3": { fill: "#33854F", ink: "#FFFFFF" }, "4": { fill: "#3FA862", ink: "#06210F" },
};

/** Block colour and the colour of what is printed on it. */
export function heatColor(level: ReturnType<typeof heatLevel>, dark: boolean): HeatColor {
  return (dark ? DARK : LIGHT)[level === null ? "none" : String(level)];
}

/** The steps shown in the legend, coolest to warmest. */
export const HEAT_LEGEND: { level: NonNullable<ReturnType<typeof heatLevel>>; label: string }[] = [
  { level: -1, label: "Below 0%" }, { level: 0, label: "0–5%" }, { level: 1, label: "5–10%" }, { level: 2, label: "10–15%" }, { level: 3, label: "15–20%" }, { level: 4, label: "20%+" },
];

/**
 * What fits on a block of this size (points): "full" = picture, name and one line of figures in normal letters;
 * "compact" = the same in small letters; "stack" = a narrow block, figures on two lines; "mini" = name and number
 * of IPOs; "name" = picture and name; "icon" = the picture only.
 */
export function blockDetail(w: number, h: number): "full" | "compact" | "stack" | "mini" | "name" | "icon" | "none" {
  if (w >= 104 && h >= 78) return "full";
  if (w >= 76 && h >= 56) return "compact";
  if (w >= 50 && h >= 66) return "stack";
  if (w >= 50 && h >= 56) return "mini";
  if (w >= 50 && h >= 44) return "name";
  if (w >= 30 && h >= 30) return "icon";
  return "none";
}

/** Height of the board for a given width: taller than wide on phones, so small sectors still have room for their figures, capped on wide screens. */
export function boardHeight(width: number): number {
  return Math.round(Math.min(width * 1.14, 470));
}
