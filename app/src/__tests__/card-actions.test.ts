/// <reference types="node" />
import { describe, expect, it } from "@jest/globals";
import * as fs from "fs";
import * as path from "path";

// The button at the bottom of an IPO card: Invest now (with an alerts bell) while bidding is on, Check allotment once
// bidding is over and the allotment is out.
describe("the buttons on an IPO card", () => {
  const card = fs.readFileSync(path.join(__dirname, "../features/ipos/components/IpoCard.tsx"), "utf8");

  it("shows the allotment check only when bidding is over and the allotment is out or due today", () => {
    expect(card).toContain('const canCheckAllotment = !canInvest && ipo.status === "closed" && (stage === "out" || stage === "today");');
    expect(card).toContain(") : canCheckAllotment ? (");
    expect(card).toContain('router.push({ pathname: "/applications/add", params: { slug: ipo.slug } });');
  });

  it("has an alerts bell beside Invest now that turns this IPO's alerts on or off", () => {
    const actions = card.slice(card.indexOf("{canInvest ? ("), card.indexOf(") : canCheckAllotment ? ("));
    expect(actions).toContain("testID={`alerts-${ipo.slug}`}");
    expect(actions).toContain("onPress={onStar}");
    expect(actions).toContain("<AlertBell on={watched}");
    const bell = fs.readFileSync(path.join(__dirname, "../features/ipos/components/AlertBell.tsx"), "utf8");
    expect(bell).toContain('accessibilityRole="switch"');
    expect(bell).toContain("const SWINGS = [-22, 20, -16, 12, -7, 0];"); // it rings when tapped
    expect(actions.indexOf("testID={`invest-${ipo.slug}`}")).toBeLessThan(actions.indexOf("testID={`alerts-${ipo.slug}`}"));
  });
});
