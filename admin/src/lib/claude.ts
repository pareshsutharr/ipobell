// Thin wrapper over the Anthropic SDK for the admin's AI drafts. Server-only: reads ANTHROPIC_API_KEY.
//
// Model: ANTHROPIC_MODEL env wins, else claude-opus-5-5. Two kinds of call:
//  - `search: true`  → Claude researches with its web search tool; the pages it read come back as `sources`.
//  - `jsonSchema`    → the reply is JSON matching the schema (structured outputs). Not combined with search.
// A refused request is re-run on a fallback model chosen by the API (server-side fallbacks, beta).
import Anthropic from "@anthropic-ai/sdk";

export class ClaudeNotConfiguredError extends Error {
  constructor() {
    super("AI drafting is not set up. Add ANTHROPIC_API_KEY to the admin environment (Vercel → Settings → Environment Variables).");
  }
}

const DEFAULT_MODEL = "claude-opus-5-5";
const FALLBACK_BETA = "server-side-fallback-2026-07-01";
/** Web search pauses its server-side loop now and then; resume at most this many times. */
const MAX_RESUMES = 5;

export interface ClaudeRequest {
  system?: string;
  prompt: string;
  /** Research with Claude's web search tool. Cannot be combined with `jsonSchema`. */
  search?: boolean;
  /** Structured output: the response is JSON matching this schema. */
  jsonSchema?: Record<string, unknown>;
  /** How hard the model thinks. Default medium. */
  effort?: "low" | "medium" | "high";
  /** Includes the model's thinking, so keep it well above the size of the answer. */
  maxTokens?: number;
}

export interface ClaudeResult {
  text: string;
  model: string;
  /** Web pages the answer was based on (only with `search: true`). */
  sources: { title: string; url: string }[];
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) throw new ClaudeNotConfiguredError();
  client ??= new Anthropic({ apiKey: key, timeout: 150_000, maxRetries: 1 });
  return client;
}

/** Keywords structured outputs accept; everything else (minimum, pattern, maxLength…) is left out. */
const KEEP = new Set(["type", "properties", "required", "items", "enum", "const", "anyOf", "allOf", "description", "$ref", "$defs", "format"]);
const FORMATS = new Set(["date-time", "time", "date", "duration", "email", "hostname", "uri", "ipv4", "ipv6", "uuid"]);

/** The schema as structured outputs need it: every object closed with `additionalProperties: false`. */
export function strictSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(strictSchema);
  if (!schema || typeof schema !== "object") return schema;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(schema as Record<string, unknown>)) {
    if (!KEEP.has(k)) continue;
    if (k === "format" && !FORMATS.has(String(v))) continue;
    if (k === "properties" || k === "$defs") out[k] = Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([p, s]) => [p, strictSchema(s)]));
    else if (k === "items" || k === "anyOf" || k === "allOf") out[k] = strictSchema(v);
    else out[k] = v;
  }
  if (out.type === "object") out.additionalProperties = false;
  return out;
}

export async function claude(req: ClaudeRequest): Promise<ClaudeResult> {
  const api = getClient();
  const model = process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL;
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: req.prompt }];
  const base = {
    model,
    max_tokens: req.maxTokens ?? 16000,
    ...(req.system ? { system: req.system } : {}),
    output_config: {
      effort: req.effort ?? "medium",
      ...(req.jsonSchema ? { format: { type: "json_schema" as const, schema: strictSchema(req.jsonSchema) as Record<string, unknown> } } : {}),
    },
    ...(req.search ? { tools: [{ type: "web_search_20260318" as const, name: "web_search" as const, max_uses: 8 }] } : {}),
    betas: [FALLBACK_BETA],
    fallbacks: "default" as const,
  };

  const texts: string[] = [];
  const seen = new Set<string>();
  const sources: { title: string; url: string }[] = [];
  let container: string | undefined;
  let reply = await api.beta.messages.create({ ...base, messages });
  for (let resumes = 0; ; resumes++) {
    for (const block of reply.content) {
      if (block.type === "text") texts.push(block.text);
      if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
        for (const r of block.content) {
          if (r.type === "web_search_result" && !seen.has(r.url)) {
            seen.add(r.url);
            sources.push({ url: r.url, title: r.title || r.url });
          }
        }
      }
    }
    container = reply.container?.id ?? container;
    if (reply.stop_reason !== "pause_turn") break;
    if (resumes >= MAX_RESUMES) throw new Error("Claude's research did not finish. Try again.");
    // Resume where the server paused: the paused reply goes back unchanged, no extra user message.
    messages.push({ role: "assistant", content: reply.content as Anthropic.Beta.BetaContentBlockParam[] });
    reply = await api.beta.messages.create({ ...base, messages, ...(container ? { container } : {}) });
  }

  if (reply.stop_reason === "refusal") throw new Error("Claude declined to write this draft.");
  if (reply.stop_reason === "max_tokens") throw new Error("Claude's answer was cut off. Try again.");
  const text = (req.jsonSchema ? reply.content.flatMap((b) => (b.type === "text" ? [b.text] : [])) : texts).join("").trim();
  if (!text) throw new Error(`Claude returned no text (${reply.stop_reason ?? "empty response"}).`);
  return { text, model: reply.model, sources };
}

/** Pull a JSON object out of a model reply even if it is wrapped in a ```json fence or prose. */
export function parseJsonObject<T>(text: string): T {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1)) as T;
    throw new Error("Claude did not return valid JSON.");
  }
}
