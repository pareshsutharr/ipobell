/// <reference types="node" />
// The India map on the state-wise screen: the outlines, what is printed on them, shading, and tapping a state.
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";
import React from "react";
import renderer, { act, type ReactTestRenderer } from "react-test-renderer";

import { drawOrder, findMapState, labelFor, mapHeightFor, mapName, oneYearBefore, shadeLevel, touchRadius } from "@/features/ipos/indiaMap";
import { MAP_CREDIT, MAP_HEIGHT, MAP_STATES, MAP_WIDTH } from "@/features/ipos/indiaMapData";

jest.mock("@/lib/theme/ThemeProvider", () => {
  const tokens = jest.requireActual<typeof import("@/lib/theme/tokens")>("@/lib/theme/tokens");
  const theme = tokens.buildTheme("light");
  return { useTheme: () => theme };
});

// the component reads the chosen language (lib/i18n), which keeps it on the phone
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) }));

// eslint-disable-next-line import/first
import { IndiaMap } from "@/features/ipos/components/IndiaMap";

const ROOT = join(__dirname, "..", "..", "..");
const state = (name: string) => findMapState(name)!;

describe("the outlines", () => {
  it("has all 28 states and 8 union territories, named exactly as the admin panel names them", () => {
    const admin = readFileSync(join(ROOT, "admin", "src", "lib", "ipo-admin-data.ts"), "utf8");
    const list = /export const INDIAN_STATES = \[([\s\S]*?)\] as const;/.exec(admin)?.[1] ?? "";
    const names = [...list.matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();
    expect(names).toHaveLength(36);
    expect(MAP_STATES.map((s) => s.name).sort()).toEqual(names);
  });

  it("shows Jammu and Kashmir and Ladakh as separate territories, reaching the northern edge of the map", () => {
    expect(state("Jammu and Kashmir")).toBeTruthy();
    expect(state("Ladakh")).toBeTruthy();
    const top = Math.min(...MAP_STATES.map((s) => s.box[1]));
    expect(top).toBe(state("Ladakh").box[1]); // nothing is north of Ladakh
    expect(top).toBeLessThan(MAP_HEIGHT * 0.02);
    // Ladakh is drawn at its full extent: one of the largest areas on the map, larger than Jammu and Kashmir
    expect(state("Ladakh").area).toBeGreaterThan(state("Jammu and Kashmir").area * 2.5);
  });

  it("island groups too small to have a shape are still drawn, as dots", () => {
    const ld = state("Lakshadweep");
    expect((ld.d.match(/M/g) ?? []).length).toBeGreaterThanOrEqual(1);
    expect(ld.box[2]).toBeGreaterThan(ld.box[0]);
    expect((state("Andaman and Nicobar Islands").d.match(/M/g) ?? []).length).toBeGreaterThan(5);
  });

  it("every outline is a closed path inside the canvas, with its label point inside its own box", () => {
    for (const s of MAP_STATES) {
      expect(s.d).toMatch(/^M[\d. ]+L/);
      expect(s.d.endsWith("Z")).toBe(true);
      expect(s.d).not.toMatch(/NaN|undefined|e-/);
      const [l, t, r, b] = s.box;
      expect(l).toBeGreaterThanOrEqual(0);
      expect(t).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(MAP_WIDTH);
      expect(b).toBeLessThanOrEqual(MAP_HEIGHT);
      expect(s.x).toBeGreaterThanOrEqual(l);
      expect(s.x).toBeLessThanOrEqual(r);
      expect(s.y).toBeGreaterThanOrEqual(t);
      expect(s.y).toBeLessThanOrEqual(b);
      expect(s.code).toMatch(/^[A-Z]{2}$/);
    }
    expect(new Set(MAP_STATES.map((s) => s.code)).size).toBe(36);
  });

  it("the states sit where they are on a real map", () => {
    const x = (n: string) => state(n).x, y = (n: string) => state(n).y;
    expect(x("Gujarat")).toBeLessThan(x("Maharashtra")); // Gujarat is west of Maharashtra's middle
    expect(x("Arunachal Pradesh")).toBeGreaterThan(x("West Bengal")); // the north-east is east of Bengal
    expect(y("Ladakh")).toBeLessThan(y("Punjab")); // north is at the top
    expect(y("Punjab")).toBeLessThan(y("Rajasthan"));
    expect(y("Kerala")).toBeGreaterThan(y("Karnataka")); // Kerala is south of Karnataka
    expect(y("Tamil Nadu")).toBeGreaterThan(y("Telangana"));
    expect(x("Andaman and Nicobar Islands")).toBeGreaterThan(x("Tamil Nadu")); // the islands are out in the east
    expect(x("Lakshadweep")).toBeLessThan(x("Kerala")); // and Lakshadweep in the west
  });

  it("credits the source of the map, as its licence asks", () => {
    expect(MAP_CREDIT).toBe("Map: DataMeet India community, CC BY 4.0");
    expect(readFileSync(join(ROOT, "app", "src", "app", "(tabs)", "(home,watchlist,allotment,profile,business)", "states", "index.tsx"), "utf8")).toContain("{MAP_CREDIT}");
  });
});

describe("names on the map", () => {
  it("big states carry their full name; long names take two lines", () => {
    for (const w of [328, 358, 408]) {
      expect(labelFor(state("Rajasthan"), w, 8.5)).toMatchObject({ kind: "name", lines: ["Rajasthan"], scale: 1 });
      expect(labelFor(state("Maharashtra"), w, 8.5)).toMatchObject({ kind: "name", lines: ["Maharashtra"] });
      expect(labelFor(state("Gujarat"), w, 8.5)).toMatchObject({ kind: "name", lines: ["Gujarat"] });
      const mp = labelFor(state("Madhya Pradesh"), w, 8.5);
      expect(mp.kind).toBe("name");
      expect(mp.kind === "name" ? mp.lines.join(" ") : "").toBe("Madhya Pradesh");
    }
  });

  it("smaller states carry their two-letter code, and the tiniest carry nothing (they are in the list below)", () => {
    expect(labelFor(state("Tripura"), 358, 8.5)).toMatchObject({ kind: "code", text: "TR" });
    expect(labelFor(state("Sikkim"), 358, 8.5)).toMatchObject({ kind: "code", text: "SK" });
    expect(labelFor(state("Kerala"), 328, 8.5)).toMatchObject({ kind: "code", text: "KL" });
    for (const tiny of ["Chandigarh", "Lakshadweep", "Puducherry", "Delhi", "Goa"]) expect(labelFor(state(tiny), 358, 8.5)).toEqual({ kind: "none" });
  });

  it("most of the country is named in full on an ordinary phone", () => {
    const kinds = MAP_STATES.map((s) => labelFor(s, 358, 8.5).kind);
    expect(kinds.filter((k) => k === "name").length).toBeGreaterThanOrEqual(14);
    expect(kinds.filter((k) => k !== "none").length).toBeGreaterThanOrEqual(28);
  });

  it("a name that only just fits is printed a little smaller, never below 80% of the normal size", () => {
    const k = labelFor(state("Karnataka"), 358, 8.5);
    expect(k).toMatchObject({ kind: "name", lines: ["Karnataka"] });
    for (const w of [328, 358, 408]) for (const s of MAP_STATES) {
      const l = labelFor(s, w, 8.5);
      if (l.kind === "none") continue;
      expect(l.scale).toBeGreaterThanOrEqual(0.8);
      expect(l.scale).toBeLessThanOrEqual(1);
      const [left, top, right, bottom] = s.box; // the label sits inside its own state
      expect(l.x).toBeGreaterThan(left);
      expect(l.x).toBeLessThan(right);
      expect(l.y).toBeGreaterThan(top);
      expect(l.y).toBeLessThan(bottom);
    }
  });

  it("no two labels are printed on the same spot", () => {
    const at = MAP_STATES.map((s) => labelFor(s, 358, 8.5)).filter((l) => l.kind !== "none") as { x: number; y: number }[];
    for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) expect(Math.hypot(at[i].x - at[j].x, at[i].y - at[j].y)).toBeGreaterThan(25);
  });

  it("the long official names are shortened on the map only", () => {
    expect(mapName("Andaman and Nicobar Islands")).toBe("Andaman & Nicobar");
    expect(mapName("Jammu and Kashmir")).toBe("Jammu & Kashmir");
    expect(mapName("Gujarat")).toBe("Gujarat");
  });
});

describe("shading, touch and dates", () => {
  it("no IPOs is the palest; any IPO is visible; the most is the darkest", () => {
    expect(shadeLevel(0, 40)).toBe(0);
    expect(shadeLevel(1, 40)).toBe(1);
    expect(shadeLevel(11, 40)).toBe(2);
    expect(shadeLevel(21, 40)).toBe(3);
    expect(shadeLevel(40, 40)).toBe(4);
    expect(shadeLevel(5, 0)).toBe(0);
    expect(shadeLevel(NaN, 10)).toBe(0);
  });

  it("small states and union territories get a round touch area of at least 32 points; big ones do not need it", () => {
    for (const small of ["Delhi", "Chandigarh", "Goa", "Puducherry", "Lakshadweep", "Sikkim", "Dadra and Nagar Haveli and Daman and Diu"]) {
      const r = touchRadius(state(small), 358);
      expect((r * 2 * 358) / MAP_WIDTH).toBeGreaterThanOrEqual(31.5);
    }
    for (const big of ["Rajasthan", "Maharashtra", "Uttar Pradesh", "Karnataka"]) expect(touchRadius(state(big), 358)).toBe(0);
  });

  it("small states are drawn after big ones, so a neighbour never covers them", () => {
    const order = drawOrder().map((s) => s.name);
    expect(order[0]).toBe("Rajasthan");
    expect(order.indexOf("Delhi")).toBeGreaterThan(order.indexOf("Haryana"));
    expect(order.indexOf("Chandigarh")).toBeGreaterThan(order.indexOf("Punjab"));
    expect(order.indexOf("Goa")).toBeGreaterThan(order.indexOf("Karnataka"));
  });

  it("the map keeps its shape at any width", () => {
    expect(mapHeightFor(1000)).toBe(MAP_HEIGHT);
    expect(mapHeightFor(358) / 358).toBeCloseTo(MAP_HEIGHT / MAP_WIDTH, 2);
  });

  it("'the last 12 months' starts one year before today", () => {
    expect(oneYearBefore("2026-11-17")).toBe("2025-11-17");
    expect(oneYearBefore("2028-02-29")).toBe("2027-03-01"); // a leap day has no twin the year before
  });
});

describe("drawn on screen", () => {
  let tree: ReactTestRenderer;
  afterEach(() => {
    act(() => tree?.unmount());
  });

  it("every state can be tapped, and tapping one reports that state", () => {
    const onPress = jest.fn();
    act(() => {
      tree = renderer.create(<IndiaMap width={358} counts={{ Gujarat: 40, Maharashtra: 12 }} onPress={onPress} />);
    });
    const targets = tree.root.findAll((n) => typeof n.props.onPress === "function" && typeof n.props.accessibilityLabel === "string" && / IPOs?$/.test(n.props.accessibilityLabel) && typeof n.type !== "string");
    const labels = new Set(targets.map((n) => n.props.accessibilityLabel as string));
    for (const s of MAP_STATES) expect([...labels].some((l) => l.startsWith(`${s.name}, `))).toBe(true);
    expect(labels.has("Gujarat, 40 IPOs")).toBe(true);
    expect(labels.has("Maharashtra, 12 IPOs")).toBe(true);
    expect(labels.has("Kerala, 0 IPOs")).toBe(true);
    const gujarat = targets.find((n) => n.props.accessibilityLabel === "Gujarat, 40 IPOs")!;
    act(() => gujarat.props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
    expect((onPress.mock.calls[0][0] as { name: string }).name).toBe("Gujarat");
  });

  it("the state with the most IPOs is drawn darkest and one with none palest", () => {
    act(() => {
      tree = renderer.create(<IndiaMap width={358} counts={{ Gujarat: 40, Maharashtra: 12 }} onPress={() => undefined} />);
    });
    const fill = (label: string) => tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.d === "string")[0]?.props.fill;
    expect(fill("Gujarat, 40 IPOs")).toBe("#B98A22");
    expect(fill("Maharashtra, 12 IPOs")).toBe("#E7C97A");
    expect(fill("Kerala, 0 IPOs")).toBe("#EFEBE0");
  });
});

describe("the screens", () => {
  const dir = join(ROOT, "app", "src", "app", "(tabs)", "(home,watchlist,allotment,profile,business)", "states");
  it("the state-wise screen shows the map first and opens a state from it", () => {
    const index = readFileSync(join(dir, "index.tsx"), "utf8");
    expect(index).toContain("<IndiaMap width={mapWidth} counts={byName} onPress={(s) => open(s.name)} />");
    expect(index.indexOf("<IndiaMap")).toBeLessThan(index.indexOf("ListFooterComponent"));
  });

  it("a state opens on its IPOs of the last 12 months, with a way to see all time", () => {
    const page = readFileSync(join(dir, "[state].tsx"), "utf8");
    expect(page).toContain("const [recent, setRecent] = useState(true);");
    expect(page).toContain("oneYearBefore(todayIst())");
    expect(page).toContain('label={t("ipoList.states.last12")}');
    expect(page).toContain('label={t("ipoList.states.allTime")}');
    const api = readFileSync(join(ROOT, "app", "src", "features", "ipos", "api.ts"), "utf8");
    expect(api).toContain("if (since) q = q.or(`open_date.gte.${since},open_date.is.null`);");
  });
});

describe("where the state comes from", () => {
  it("list rows and state pages read the state from the directory, which falls back to the registered office address", () => {
    const api = readFileSync(join(ROOT, "app", "src", "features", "ipos", "api.ts"), "utf8");
    expect(api).toContain('supabase.from("ipo_directory").select("id, state").not("state", "is", null)');
    expect(api).not.toContain('from("ipo_admin_data")');
  });
});
