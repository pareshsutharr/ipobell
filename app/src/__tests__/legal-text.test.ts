/// <reference types="node" />
import { describe, expect, it } from "@jest/globals";
import * as fs from "fs";
import * as path from "path";

import { en } from "@/lib/i18n/en";

// Guards for the legal and consent text. These fail when someone shows the house view somewhere new without the
// disclaimer, or collects a PAN without the consent line.

const SRC = path.join(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : sourceFiles(full);
    return /\.tsx?$/.test(e.name) ? [full] : [];
  });
}
// Always "/" between folders, so the expected paths below match on Windows too.
const files = sourceFiles(SRC).map((f) => ({ file: path.relative(SRC, f).split(path.sep).join("/"), text: fs.readFileSync(f, "utf8") }));
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), "utf8");

describe("house view disclaimer", () => {
  it("has one wording, and it says the right things", () => {
    const verdict = read("features/insights/verdict.ts");
    const full = /export const HOUSE_VIEW_DISCLAIMER = "([^"]+)"/.exec(verdict)?.[1] ?? "";
    const short = /export const HOUSE_VIEW_DISCLAIMER_SHORT = "([^"]+)"/.exec(verdict)?.[1] ?? "";
    expect(full).toMatch(/opinion/i);
    expect(full).toMatch(/not SEBI-registered investment advice/);
    expect(short).toMatch(/not investment advice/);
    // the English wording on screen comes from the translation table and must be the same text
    expect(en["ipoList.insights.disclaimer"]).toBe(full);
    expect(en["ipoList.insights.disclaimerShort"]).toBe(short);
  });

  it("every screen that shows a verdict label also shows the disclaimer", () => {
    const showing = files.filter((f) => f.file.endsWith(".tsx") && /verdictMeta\(/.test(f.text) && /\b(verdict|v)\.label\b/.test(f.text));
    expect(showing.map((f) => f.file).sort()).toEqual(["features/insights/components/InsightSection.tsx", "features/insights/components/LatestInsights.tsx", "features/insights/components/ResearchNote.tsx"]);
    for (const f of showing) {
      expect({ file: f.file, hasDisclaimer: /\{HOUSE_VIEW_DISCLAIMER(_SHORT)?\}|\{houseViewDisclaimer\(t(, "short")?\)\}/.test(f.text) }).toEqual({ file: f.file, hasDisclaimer: true });
    }
  });

  it("verdict labels never use buy / sell / subscribe / avoid", () => {
    // the labels are in the translation tables (ipoList.insights.verdict.*), in every language
    const keys = ["ipoList.insights.verdict.positive", "ipoList.insights.verdict.cautious", "ipoList.insights.verdict.neutral"] as const;
    const labels = keys.map((k) => en[k]);
    expect(labels.length).toBe(3);
    for (const l of labels) expect(l).not.toMatch(/\b(buy|sell|subscribe|avoid|apply)\b/i);
  });
});

describe("PAN consent", () => {
  it("the consent line covers storage, the registrar and removal", () => {
    const text = /export const PAN_CONSENT_TEXT =\s*"([^"]+)"/.exec(read("features/applications/pan.ts"))?.[1] ?? "";
    expect(text).toMatch(/encrypted/);
    expect(text).toMatch(/registrar/);
    expect(text).toMatch(/Remove it any time/);
  });

  it("every place that saves a PAN shows the consent line and asks for the holder's permission", () => {
    // Since 17 Nov 2026 a PAN is saved in one place only: the family member form, used by both screens.
    const saving = files.filter((f) => f.file.endsWith(".tsx") && /useAddPan\(/.test(f.text));
    expect(saving.map((f) => f.file.split("/").pop())).toEqual(["MemberForm.tsx"]);
    for (const f of saving) {
      // shown in the reader's language; the English of those keys is checked against the constants below
      expect({ file: f.file, hasConsent: /\{PAN_CONSENT_TEXT\}|\{t\("allotment\.pan\.consent"\)\}/.test(f.text) }).toEqual({ file: f.file, hasConsent: true });
      expect({ file: f.file, asksHolder: /\{PAN_HOLDER_CONSENT_TEXT\}|\{t\("allotment\.consent\.holder"\)\}/.test(f.text) }).toEqual({ file: f.file, asksHolder: true });
    }
    // the translated consent keys say, in English, exactly what the versioned constants say
    const en = read("lib/i18n/areas/allotment.ts");
    const holder = /export const PAN_HOLDER_CONSENT_TEXT =\s*"([^"]+)"/.exec(read("features/applications/family.ts"))?.[1] ?? "";
    const consent = /export const PAN_CONSENT_TEXT =\s*"([^"]+)"/.exec(read("features/applications/pan.ts"))?.[1] ?? "";
    expect(holder.length).toBeGreaterThan(40);
    expect(en).toContain(`"allotment.consent.holder": ${JSON.stringify(holder)},`);
    expect(en).toContain(`"allotment.pan.consent": ${JSON.stringify(consent)},`);
    const screens = files.filter((f) => /<MemberForm\b/.test(f.text)).map((f) => f.file.split("/").pop()).sort();
    expect(screens).toEqual(["add.tsx", "pans.tsx"]);
  });
});

describe("privacy policy and welcome screen", () => {
  const privacy = read("app/(tabs)/(home,watchlist,allotment,profile,business)/legal/privacy.tsx");

  it("discloses each kind of data the app really collects", () => {
    for (const topic of [/usage events/i, /searches/i, /PAN numbers/i, /registrar/i, /Business enquiries/i, /Error reports/i, /Push token/i, /18 months/, /90 days/, /Questions you ask in the IPO chat/, /Anthropic \(Claude\)/, /one year/]) {
      expect(privacy).toMatch(topic);
    }
  });

  it("does not promise things the app does not do", () => {
    expect(privacy).not.toMatch(/purchase records/i);
    expect(privacy).not.toMatch(/when you first open the app we create an anonymous account/i);
    expect(privacy).not.toMatch(/label: "Email support", url: env\.links\.support/);
  });

  it("the welcome screen says usage is recorded before the user continues", () => {
    const welcome = read("app/welcome.tsx");
    expect(welcome).toMatch(/recording how you use the app/);
    expect(welcome).toMatch(/privacy policy/);
  });
});
