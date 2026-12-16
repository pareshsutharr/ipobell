// The Anthropic client for the Edge Functions (Deno). Kept apart from claude.ts so the unit tests, which run in
// Node, never load the npm: import.
import Anthropic from "npm:@anthropic-ai/sdk@1.21.0";

import type { MessagesClient } from "./claude.ts";

export function claudeClient(apiKey: string): MessagesClient {
  return new Anthropic({ apiKey }) as unknown as MessagesClient;
}
