import assert from "node:assert/strict";
import { test } from "node:test";

import { describeToolResult, SOURCE_TO_TOOL, TOOL_LABEL, toolLabel } from "../src/lib/analytics-format.ts";
import { ANALYTICS_TOOLS } from "../src/lib/types.ts";

test("every tool in the filter has a label", () => {
  for (const t of ANALYTICS_TOOLS) assert.ok(TOOL_LABEL[t], t);
  assert.equal(toolLabel("health_check"), "Balance sheet check");
  assert.equal(SOURCE_TO_TOOL["balance-sheet-check"], "health_check");
});

test("valuation result reads as a sentence", () => {
  assert.equal(
    describeToolResult("valuation", { pat: 4.5, sector: "Chemicals", rule_low: 54, rule_high: 81, peer_low: 60, peer_high: 95, peers: 6 }),
    "₹54–81 Cr by sector multiple · ₹60–95 Cr by peers · Chemicals · PAT ₹4.5 Cr",
  );
  assert.equal(describeToolResult("valuation", { pat: 2, sector: "IT", rule_low: 20, rule_high: 30 }), "₹20–30 Cr by sector multiple · IT · PAT ₹2 Cr");
  assert.equal(describeToolResult("valuation", {}), "Valuation range shown");
});

test("peer comparison result", () => {
  assert.equal(describeToolResult("peers", { sector: "Pharma", peers: 1, entered: 3 }), "Pharma · 1 peer · 3 figures entered");
  assert.equal(describeToolResult("peers", null), "Peer comparison shown");
});

test("balance sheet check result gives counts only, no judgement", () => {
  const text = describeToolResult("health_check", { source: "file", years: 3, figures: 20, checks_met: 4, checks_not_met: 1 });
  assert.equal(text, "4 rule checks met · 1 not met · 3 years · from a file");
  assert.equal(describeToolResult("health_check", { source: "typed", years: 1, checks_met: 1, checks_not_met: 0 }), "1 rule check met · 0 not met · 1 year · typed in");
  assert.equal(describeToolResult("health_check", {}), "Balance sheet check finished");
  assert.doesNotMatch(text, /\b(good|bad|strong|weak|healthy|ready|eligible)\b/i);
});

test("older tools are unchanged", () => {
  assert.equal(describeToolResult("book_call", {}), "Call requested");
  assert.equal(describeToolResult("issue_cost", { issue_size_cr: 30, total_cr: 2.4 }), "₹2.4 Cr cost on ₹30 Cr");
});
