// Claude for the Edge Functions: one request that must come back as JSON matching a schema (structured outputs).
// The Anthropic client is passed in (see claude-client.ts), so this file has no network import and the request and
// error handling are unit-tested with a fake client.

/** The model every server call uses unless ANTHROPIC_MODEL is set. */
export const CLAUDE_MODEL = "claude-opus-5-5";

/** A refused request is re-run on a fallback model chosen by the API (server-side fallbacks, beta). */
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export class ClaudeError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ClaudeError";
    this.status = status;
  }
}

type Block = { type: string; text?: string };
interface ClaudeReply {
  model: string;
  stop_reason: string | null;
  content: Block[];
}

/** The part of the Anthropic SDK client used here (`client.beta.messages.create`). */
export interface MessagesClient {
  beta: { messages: { create(body: Record<string, unknown>, options?: { timeout?: number; maxRetries?: number }): Promise<unknown> } };
}

export interface ClaudeJsonRequest {
  client: MessagesClient;
  model?: string;
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
  /** How hard the model thinks: low for short lookups and labels, medium for longer answers. */
  effort?: "low" | "medium" | "high";
  /** Includes the model's thinking, so keep it well above the size of the answer. */
  maxTokens?: number;
  timeoutMs?: number;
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

/** Ask for JSON matching `schema`. Returns the parsed object and the model that answered. */
export async function claudeJson(req: ClaudeJsonRequest): Promise<{ data: unknown; model: string }> {
  let reply: ClaudeReply;
  try {
    reply = (await req.client.beta.messages.create(
      {
        model: req.model ?? CLAUDE_MODEL,
        max_tokens: req.maxTokens ?? 8000,
        system: req.system,
        messages: [{ role: "user", content: req.prompt }],
        output_config: { effort: req.effort ?? "low", format: { type: "json_schema", schema: strictSchema(req.schema) } },
        betas: [FALLBACK_BETA],
        fallbacks: "default",
      },
      { timeout: req.timeoutMs ?? 45_000, maxRetries: 1 },
    )) as ClaudeReply;
  } catch (e) {
    // The SDK's errors carry the HTTP status (0 when the request never got an answer: network, timeout).
    const status = e && typeof e === "object" && typeof (e as { status?: unknown }).status === "number" ? (e as { status: number }).status : 0;
    throw new ClaudeError(e instanceof Error ? e.message : "network error", status);
  }
  if (reply.stop_reason === "refusal") throw new ClaudeError("the model declined to answer", 422);
  if (reply.stop_reason === "max_tokens") throw new ClaudeError("the answer was cut off (max_tokens)", 502);
  const text = reply.content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("").trim();
  if (!text) throw new ClaudeError(`no text (${reply.stop_reason ?? "empty"})`, 502);
  try {
    return { data: parseJson(text), model: reply.model };
  } catch {
    throw new ClaudeError("the model did not return valid JSON", 502);
  }
}

/** JSON from a model reply, even if wrapped in a ```json fence or surrounded by prose. */
export function parseJson(text: string): unknown {
  const t = text.trim();
  try {
    return JSON.parse(t);
  } catch {
    const start = t.indexOf("{");
    const end = t.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(t.slice(start, end + 1));
    throw new Error("not JSON");
  }
}
