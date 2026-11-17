/// <reference types="node" />
// Which IPO tab the home screen opens on.
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";

import { defaultSegment, SEGMENT_ORDER } from "@/features/ipos/defaultSegment";

describe("the tab the home screen opens on", () => {
  it("Open when something is open", () => {
    expect(defaultSegment({ open: 2, upcoming: 3, closed: 1, listed: 50 })).toBe("open");
    expect(defaultSegment({ open: 1, upcoming: 0, closed: 0, listed: 0 })).toBe("open");
  });

  it("Upcoming when nothing is open (the case on 17 Nov 2026: 0 open, 3 upcoming)", () => {
    expect(defaultSegment({ open: 0, upcoming: 3, closed: 0, listed: 60 })).toBe("upcoming");
  });

  it("Closed (awaiting allotment or listing) when nothing is open or upcoming, then Listed", () => {
    expect(defaultSegment({ open: 0, upcoming: 0, closed: 4, listed: 60 })).toBe("closed");
    expect(defaultSegment({ open: 0, upcoming: 0, closed: 0, listed: 60 })).toBe("listed");
  });

  it("Open when every tab is empty, so the usual 'nothing open' message shows", () => {
    expect(defaultSegment({ open: 0, upcoming: 0, closed: 0, listed: 0 })).toBe("open");
  });

  it("waits on a tab that is still loading instead of jumping past it and back", () => {
    expect(defaultSegment({})).toBe("open");
    expect(defaultSegment({ open: undefined, upcoming: 3 })).toBe("open");
    expect(defaultSegment({ open: 0, upcoming: undefined, closed: 4 })).toBe("upcoming");
    expect(defaultSegment({ open: 0, upcoming: 0, closed: undefined, listed: 9 })).toBe("closed");
    expect(defaultSegment({ open: 0, upcoming: 0, closed: 0, listed: undefined })).toBe("listed");
  });

  it("goes through the tabs in the order they are shown", () => {
    expect(SEGMENT_ORDER).toEqual(["open", "upcoming", "closed", "listed"]);
  });

  it("a tab the person tapped, or a link asked for, always wins, and a board filter does not move them", () => {
    const home = readFileSync(join(__dirname, "..", "app", "(tabs)", "(home)", "index.tsx"), "utf8");
    expect(home).toContain("const segment: IpoStatus = chosen ?? defaultSegment({");
    expect(home).toContain("const setSegment = setChosen;");
    expect(home).toContain("if (isStatus(params.segment)) setChosen(params.segment);");
    expect(home).toMatch(/const setBoard = \(b: Board \| null\) => \{\s+setChosen\(segment\);/);
  });
});
