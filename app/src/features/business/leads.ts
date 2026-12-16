// Lead capture for the "Get Listed" tools. Rows land in public.business_leads (RPC) and are forwarded
// to beipoready.com/api/leads by a DB trigger, so app leads reach the same inbox as website leads.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation } from "@tanstack/react-query";
import * as Application from "expo-application";
import { useCallback, useEffect, useState } from "react";

import type { Translate } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";

export type LeadSource = "readiness-tool" | "eligibility-check" | "issue-size-calculator" | "issue-cost-estimator" | "sme-ipo-checklist" | "book-call" | "business-hub" | "balance-sheet-check";

export interface LeadContact {
  name: string;
  phone: string;
  email: string;
  company: string;
}

export interface LeadInput extends LeadContact {
  source: LeadSource;
  message?: string;
  payload?: Record<string, unknown>;
  readinessScore?: number;
}

const CONTACT_KEY = "ipobell.business.contact.v1";

export const EMPTY_CONTACT: LeadContact = { name: "", phone: "", email: "", company: "" };

export function isValidEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
}
export function normalizePhone(v: string): string {
  return v.replace(/[^0-9+ ]/g, "").slice(0, 16);
}
export function isValidPhone(v: string): boolean {
  const digits = v.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 13;
}

export type ContactProblem = "name" | "contact" | "phone" | "email";

const CONTACT_PROBLEM_TEXT: Record<ContactProblem, string> = {
  name: "Please enter your name.",
  contact: "Add a phone number or an email so we can reach you.",
  phone: "That phone number doesn't look right.",
  email: "That email doesn't look right.",
};

/** What is wrong with the contact details, as a code the form can word in the chosen language. */
export function contactProblem(c: LeadContact): ContactProblem | null {
  if (c.name.trim().length < 2) return "name";
  const hasPhone = c.phone.trim().length > 0;
  const hasEmail = c.email.trim().length > 0;
  if (!hasPhone && !hasEmail) return "contact";
  if (hasPhone && !isValidPhone(c.phone)) return "phone";
  if (hasEmail && !isValidEmail(c.email)) return "email";
  return null;
}

/** The problem in words: English by default, or in the chosen language when the screen passes its `t`. */
export function validateContact(c: LeadContact, t?: Translate): string | null {
  const p = contactProblem(c);
  if (!p) return null;
  return t ? t(`businessTools.lead.err.${p}`) : CONTACT_PROBLEM_TEXT[p];
}

/** Remembers name / phone / email on the device so a business owner fills the form once. */
export function useSavedContact(): [LeadContact, (c: LeadContact) => void, boolean] {
  const [contact, setContact] = useState<LeadContact>(EMPTY_CONTACT);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(CONTACT_KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<LeadContact>;
          setContact({ ...EMPTY_CONTACT, ...parsed });
        }
      })
      .catch(() => undefined)
      .finally(() => setLoaded(true));
  }, []);
  const save = useCallback((c: LeadContact) => {
    setContact(c);
    AsyncStorage.setItem(CONTACT_KEY, JSON.stringify(c)).catch(() => undefined);
  }, []);
  return [contact, save, loaded];
}

/** `code` says what went wrong so the form can word it in the chosen language; `message` is the English (or the server's hint). */
export type LeadProblem = ContactProblem | "limit" | "contactRequired" | "failed";
export class LeadError extends Error {
  code: LeadProblem;
  constructor(message: string, code: LeadProblem = "failed") {
    super(message);
    this.code = code;
  }
}

export async function submitLead(input: LeadInput): Promise<string> {
  const problem = contactProblem(input);
  if (problem) throw new LeadError(CONTACT_PROBLEM_TEXT[problem], problem);
  const { data, error } = await supabase.rpc("submit_business_lead", {
    p_source: input.source,
    p_name: input.name.trim(),
    p_phone: input.phone.trim() || null,
    p_email: input.email.trim() || null,
    p_company: input.company.trim() || null,
    p_message: input.message ?? null,
    p_payload: input.payload ?? {},
    p_readiness_score: input.readinessScore ?? null,
    p_app_version: Application.nativeApplicationVersion ?? null,
  });
  if (error) {
    const anyE = error as { message?: string; hint?: string };
    if (anyE.message?.includes("LEAD_LIMIT")) throw new LeadError(anyE.hint ?? "You have sent several requests today. We'll call you back.", "limit");
    if (anyE.message?.includes("CONTACT_REQUIRED")) throw new LeadError(anyE.hint ?? "Add a phone number or an email.", "contactRequired");
    throw new LeadError(anyE.message ?? "Couldn't send right now. Please try again or call us.", "failed");
  }
  return String(data);
}

export function useSubmitLead() {
  return useMutation({ mutationFn: submitLead });
}
