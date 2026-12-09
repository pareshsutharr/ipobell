import { describe, expect, it } from "@jest/globals";

import { greetingFor } from "@/features/business/greeting";
import { startsOnBusiness } from "@/features/business/startScreen";

describe("where a business owner starts", () => {
  it("opens on their business only for a plain start, and only for an owner", () => {
    expect(startsOnBusiness("/", "business", {})).toBe(true);
    expect(startsOnBusiness("/", "investor", {})).toBe(false);
    expect(startsOnBusiness("/ipo/x-ipo", "business", {})).toBe(false); // opened from a link
    expect(startsOnBusiness("/", "business", { segment: "open" })).toBe(false); // opened from a notification
  });
});

describe("greeting on the first page", () => {
  it("follows the hour", () => {
    expect([greetingFor(6), greetingFor(12), greetingFor(16), greetingFor(21)]).toEqual(["Good morning", "Good afternoon", "Good afternoon", "Good evening"]);
  });
});
