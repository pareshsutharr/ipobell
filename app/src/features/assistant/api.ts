import { AskError } from "@/features/ipos/api";
import { classifyFailure } from "@/features/ipos/ask";
import type { Language } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";

import { parseAssistantResponse, type AssistantResult } from "./assistant";

/** Ask the home-screen assistant. Throws AskError with a message that can be shown as is. */
export async function askAssistant(question: string, history: { role: "user" | "assistant"; text: string }[], lang: Language): Promise<AssistantResult> {
  let data: unknown;
  try {
    const res = await supabase.functions.invoke("ask-assistant", { body: { question, history, lang } });
    if (res.error) {
      // supabase-js puts the HTTP response of a failed function call on error.context
      const response = (res.error as { context?: unknown }).context;
      const f = response && typeof (response as Response).status === "number" ? classifyFailure((response as Response).status, await (response as Response).json().catch(() => null)) : classifyFailure(null, null);
      throw new AskError(f.kind, f.message);
    }
    data = res.data;
  } catch (e) {
    if (e instanceof AskError) throw e;
    const f = classifyFailure(null, null);
    throw new AskError(f.kind, f.message);
  }
  const parsed = parseAssistantResponse(data);
  if (!parsed) {
    const f = classifyFailure(500, null);
    throw new AskError(f.kind, f.message);
  }
  return parsed;
}
