import { describe, expect, it } from "@jest/globals";
import { historyFor, parseAssistantResponse, STARTERS, type AssistantMessage } from "@/features/assistant/assistant";
import { en } from "@/lib/i18n/en";
import { gu } from "@/lib/i18n/gu";
import { hi } from "@/lib/i18n/hi";
import { mr } from "@/lib/i18n/mr";

describe("parseAssistantResponse", () => {
  it("keeps a good answer, safe IPO links and allowed buttons only", () => {
    const r = parseAssistantResponse({
      outcome: "answered",
      answer: "• A Ltd (SME): opens 18 Dec",
      ipos: [{ slug: "a-ltd", name: "A Ltd" }, { slug: "../evil", name: "X" }, { slug: "a-ltd", name: "dup" }, { slug: "b", name: "" }],
      actions: [{ label: "Check eligibility", route: "/business/eligibility" }, { label: "Bad", route: "https://example.com" }],
      remaining: 12.7,
    });
    expect(r).toEqual({ outcome: "answered", answer: "• A Ltd (SME): opens 18 Dec", ipos: [{ slug: "a-ltd", name: "A Ltd" }], actions: [{ label: "Check eligibility", route: "/business/eligibility" }], remaining: 12 });
  });

  it("rejects anything that is not an answer", () => {
    expect(parseAssistantResponse(null)).toBeNull();
    expect(parseAssistantResponse({ outcome: "not_found", answer: "x" })).toBeNull();
    expect(parseAssistantResponse({ outcome: "answered", answer: "  " })).toBeNull();
  });
});

describe("historyFor", () => {
  it("sends only questions that got an answer, newest last", () => {
    const result = { outcome: "answered" as const, answer: "Two are open.", ipos: [], actions: [], remaining: null };
    const messages: AssistantMessage[] = [
      { id: "1", role: "user", text: "Open IPOs?" },
      { id: "2", role: "assistant", text: "Two are open.", result },
      { id: "3", role: "user", text: "And SME?" },
      { id: "4", role: "assistant", text: "Busy", failure: "busy" },
    ];
    expect(historyFor(messages)).toEqual([
      { role: "user", text: "Open IPOs?" },
      { role: "assistant", text: "Two are open." },
    ]);
  });
});

it("every ready question is worded in all four languages", () => {
  for (const key of STARTERS) {
    expect(en[key]).toBeTruthy();
    for (const table of [hi, gu, mr]) expect(table[key]).toBeTruthy();
  }
});
