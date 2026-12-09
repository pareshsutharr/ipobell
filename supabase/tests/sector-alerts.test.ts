import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_PER_OWNER, parseSector, planAlerts } from "../functions/_shared/sector-alerts.ts";

const M = "Manufacturing / Engineering";
const ipo = (n: number, sector = M) => ({ id: String(n), slug: "ipo-" + n, name: "IPO " + n, sector });

test("only a known sector is accepted from the model", () => {
  assert.equal(parseSector({ sector: M }), M);
  for (const bad of [{ sector: "Unclear" }, { sector: "Space" }, null, "x"]) assert.equal(parseSector(bad), null);
});

test("owners hear about their own sector, once, and not too many at a time", () => {
  const ipos = [ipo(1), ipo(2), ipo(3), ipo(4, "Textile / Apparel"), ipo(5, "Other")];
  const owners = [{ user_id: "a", sector: M }, { user_id: "b", sector: "Other" }];
  const plan = planAlerts(ipos, owners, new Set(["sector_ipo:ipo-1:a"]));
  assert.deepEqual(plan.map((p) => p.dedupeKey), ["sector_ipo:ipo-2:a", "sector_ipo:ipo-3:a"]);
  assert.equal(plan.length, MAX_PER_OWNER);
  assert.match(plan[0].body, /Compare your company/);
});
