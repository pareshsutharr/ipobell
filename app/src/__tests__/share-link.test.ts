/// <reference types="node" />
import { describe, expect, it } from "@jest/globals";
import * as fs from "fs";
import * as path from "path";

// Sharing an IPO must link to our own website's IPO page, never to the data source's page.
describe("the link in a shared IPO", () => {
  const helpers = fs.readFileSync(path.join(__dirname, "../features/ipos/components/detail/helpers.ts"), "utf8");
  const env = fs.readFileSync(path.join(__dirname, "../lib/env.ts"), "utf8");

  it("is the IPO's page on beipoready.com", () => {
    expect(env).toContain('website: "https://beipoready.com"');
    expect(helpers).toContain("return `${env.links.website}/ipo/${encodeURIComponent(slug)}`;");
    expect(helpers).toContain("ipoPageUrl(ipo.slug),");
  });

  it("never uses the data source's link", () => {
    expect(helpers).not.toContain("web_url");
    expect(helpers.toLowerCase()).not.toContain("ipoguru");
  });
});
