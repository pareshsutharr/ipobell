import { describe, expect, it } from "@jest/globals";

import { missingFor, mergeMonths } from "@/features/business/missing";

describe("gaps left by a file", () => {
  it("separates the questions that matter from the optional ones", () => {
    const gaps = missingFor("hotels", { totalRooms: 60, occupiedRooms: 40, revenue: 10, staffCost: 2 });
    expect(gaps.needed.map((i) => i.key)).toEqual(["roomPrice", "bookings", "costs"]);
    expect(gaps.optional.map((i) => i.key)).toEqual(["commission", "receivables"]);
  });

  it("keeps an answer typed in the app when the sheet leaves it empty, and lets the sheet win otherwise", () => {
    const app = { "2026-11": { totalRooms: 60, roomPrice: 4000, revenue: 9 } };
    expect(mergeMonths("hotels", app, { "2026-11": { revenue: 12 }, "2026-10": { revenue: 8 } })).toEqual({
      "2026-11": { totalRooms: 60, roomPrice: 4000, revenue: 12 },
      "2026-10": { revenue: 8 },
    });
  });

  it("takes the new data alone when the two together cannot be right", () => {
    expect(mergeMonths("hotels", { "2026-11": { totalRooms: 10 } }, { "2026-11": { occupiedRooms: 40 } })["2026-11"]).toEqual({ occupiedRooms: 40 });
  });
});
