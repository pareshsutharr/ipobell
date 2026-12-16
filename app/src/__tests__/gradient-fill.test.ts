import { describe, expect, it } from "@jest/globals";

import { splitAlpha } from "@/components/ui/GradientFill";

// Native SVG ignores the alpha inside stopColor; it must arrive as stopOpacity (the open story was black on iPhone).
describe("splitAlpha", () => {
  it("moves rgba alpha into the opacity", () => {
    expect(splitAlpha("rgba(0,0,0,0.30)")).toEqual({ color: "rgb(0, 0, 0)", opacity: 0.3 });
    expect(splitAlpha("rgba(255, 128, 0, 0.04)")).toEqual({ color: "rgb(255, 128, 0)", opacity: 0.04 });
  });
  it("reads 8- and 4-digit hex and transparent", () => {
    expect(splitAlpha("#00000080")).toEqual({ color: "#000000", opacity: 128 / 255 });
    expect(splitAlpha("#0008")).toEqual({ color: "#000", opacity: 136 / 255 });
    expect(splitAlpha("transparent")).toEqual({ color: "#000000", opacity: 0 });
  });
  it("leaves solid colours solid", () => {
    expect(splitAlpha("#F59E0B")).toEqual({ color: "#F59E0B", opacity: 1 });
    expect(splitAlpha("rgb(1,2,3)")).toEqual({ color: "rgb(1, 2, 3)", opacity: 1 });
  });
});
