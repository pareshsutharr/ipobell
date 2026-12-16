import { describe, expect, it } from "@jest/globals";

import { cardQuestions, followUps, instantAnswer, instantKind, PROMPT_GROUPS, questionLabel, SUBSCRIPTION_QUESTION } from "@/features/ipos/askInstant";
import { enT, SUGGESTED_QUESTIONS } from "@/features/ipos/ask";
import type { Translate } from "@/lib/i18n";
import type { Ipo } from "@/features/ipos/types";

const ipo = (extra: Partial<Ipo> = {}): Ipo =>
  ({
    id: "1", slug: "acme", name: "Acme Ltd", display_name: "Acme", board: "sme", status: "open", dates_tba: false,
    open_date: "2026-12-09", close_date: "2026-12-11", allotment_date: "2026-12-12", refund_date: null, credit_to_demat_date: "2026-12-15", listing_date: "2026-12-16",
    price_band: "95-100", price_min: 95, price_max: 100, issue_price: null, issue_size_cr: 42.5, lot_size: 1200, min_investment: 120000,
    sale_type: "Fresh Issue", face_value: 10, lot_calculator: [],
    sub_total: 12.4, sub_qib: 3.1, sub_nii: 20.2, sub_retail: 15.05, sub_employee: null, sub_updated_at: "2026-12-10T10:00:00Z",
    registrar: { name: "Bigshare Services" }, lead_managers: [{ name: "Hem Securities" }],
    ...extra,
  }) as unknown as Ipo;

describe("instantKind", () => {
  it("sends questions about figures to the card", () => {
    expect(instantKind("What is the price band and minimum investment?")).toBe("price");
    expect(instantKind("What are the important dates?")).toBe("dates");
    expect(instantKind("When is the allotment?")).toBe("dates");
    expect(instantKind(SUBSCRIPTION_QUESTION)).toBe("subscription");
    expect(instantKind("Who is the registrar and lead manager?")).toBe("registrar");
  });
  it("sends opinions and open questions to the AI", () => {
    expect(instantKind("Is the price band too expensive?")).toBeNull();
    expect(instantKind("Should I apply?")).toBeNull();
    expect(instantKind("What is the GMP today?")).toBeNull();
    expect(instantKind("What does the company do?")).toBeNull();
    expect(instantKind("Where will the money be used?")).toBeNull();
  });
});

describe("instantAnswer", () => {
  it("price: band, lots and the SME two-lot minimum", () => {
    const card = instantAnswer(ipo(), "What is the price band and minimum investment?", "2026-12-10");
    expect(card?.kind).toBe("price");
    expect(card?.rows.find((r) => r.label === "Price band")?.value).toBe("₹95 – ₹100");
    expect(card?.rows.find((r) => r.label === "Minimum to apply")?.value).toBe("₹2,40,000 (2 lots)");
    expect(card?.lead).toContain("₹2,40,000");
  });
  it("dates: a timeline that marks today and the next step", () => {
    const card = instantAnswer(ipo(), "What are the important dates?", "2026-12-11");
    const states = card?.timeline?.map((s) => `${s.label}:${s.state}`);
    expect(states).toEqual(["Opens:done", "Closes:now", "Allotment:later", "Shares in demat:later", "Listing:later"]);
    expect(card?.lead).toBe("Bidding closes today, Fri, 11 Dec 2026.");
  });
  it("dates: the next step is marked when nothing is today", () => {
    const card = instantAnswer(ipo(), "important dates", "2026-12-13");
    expect(card?.timeline?.find((s) => s.state === "next")?.label).toBe("Shares in demat");
  });
  it("subscription: times per group, and a note before bidding starts", () => {
    const card = instantAnswer(ipo(), SUBSCRIPTION_QUESTION, "2026-12-10");
    expect(card?.rows[0]).toEqual({ label: "Overall", value: "12.4x", strong: true });
    expect(card?.lead).toContain("still open");
    const before = instantAnswer(ipo({ status: "upcoming", open_date: "2026-12-20", sub_total: null, sub_qib: null, sub_nii: null, sub_retail: null }), SUBSCRIPTION_QUESTION, "2026-12-10");
    expect(before?.rows).toEqual([]);
    expect(before?.lead).toContain("has not started");
  });
  it("falls back to the AI when the data is missing", () => {
    expect(instantAnswer(ipo({ registrar: null, lead_managers: [] }), "Who is the registrar?", "2026-12-10")).toBeNull();
    expect(instantAnswer(ipo(), "What are the main risks?", "2026-12-10")).toBeNull();
  });
});

describe("prompts", () => {
  it("every guided prompt is a server question or answered instantly", () => {
    for (const q of PROMPT_GROUPS.flatMap((g) => g.questions)) {
      expect(SUGGESTED_QUESTIONS.includes(q) || instantKind(q) !== null).toBe(true);
    }
  });
  it("follow-ups are related and never repeat a question", () => {
    const next = followUps("What is the price band and minimum investment?", ["What is the price band and minimum investment?"]);
    expect(next).toHaveLength(3);
    expect(next[0]).toBe("What are the important dates?");
    const asked = ["What are the main risks?", "What are the company's strengths?"];
    expect(followUps("What are the main risks?", asked).some((q) => asked.includes(q))).toBe(false);
  });
  it("every ready question is shown in the person's language, and in English exactly as matched", () => {
    const marked: Translate = (key) => `#${key}`;
    const all = [...SUGGESTED_QUESTIONS, ...PROMPT_GROUPS.flatMap((g) => g.questions), ...(["open", "upcoming", "listed"] as const).flatMap((s) => cardQuestions(s))];
    for (const q of all) {
      expect(questionLabel(q, marked)).toMatch(/^#ipoDetail\.q\./);
      expect(questionLabel(q, enT)).toBe(q);
    }
    expect(questionLabel("Typed by the person", marked)).toBe("Typed by the person");
  });
  it("the IPO page card leads with what matters at that stage", () => {
    expect(cardQuestions("open")[0]).toBe(SUBSCRIPTION_QUESTION);
    expect(cardQuestions("upcoming")[0]).toContain("price band");
    expect(cardQuestions("listed")).toHaveLength(4);
  });
});
