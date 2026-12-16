// ask-assistant — the home-screen AI assistant. Answers questions about IPOs across the app (open and upcoming
// issues, IPOs by date, sector, state or board, how past IPOs listed, one company's details, news, IPO terms).
//
// Claude looks things up with tools that read the app's own data (see _shared/assistant.ts for the tools, the rules
// and the answer checks); it never answers facts about IPOs from memory and never gives advice.
//
// POST (user JWT; guest accounts included) { "question": "...", "history"?: [{ role, text }], "lang"?: "en"|"hi"|"gu"|"mr" }
//   200 { ok, outcome: "answered" | "refused", answer, ipos: [{ slug, name }], actions[], disclaimer, remaining }
//   400 bad input · 401 not signed in · 429 daily limit · 503 ANTHROPIC_API_KEY not set · 502 model unreachable
//
// Secrets: ANTHROPIC_API_KEY (required). Optional: ANTHROPIC_MODEL (default claude-opus-5-5), ASSISTANT_DAILY_LIMIT.

import { adminClient, AuthError, requireUser } from "../_shared/auth.ts";
import {
  ASSISTANT_DAILY_LIMIT, ASSISTANT_DISCLAIMER, ASSISTANT_GMP, ASSISTANT_GREETING, ASSISTANT_REFUSAL, ASSISTANT_SYSTEM, ASSISTANT_TOOLS, asLanguage, assistantPrompt, boardArg,
  checkAssistantQuestion, cleanAssistantAnswer, cleanHistory, closestNames, currentStatus, dedupeRows, matchesKeywords, whatItDoes, isAssistantAdvice, isAssistantGreeting, isGmpQuestion, linkedIpos, MAX_TOOL_ROUNDS, nameArg, newsArgs, rowForModel,
  SEARCH_COLUMNS, SEARCH_SCAN, searchArgs, summarise, todayInIndia, type IpoLink, type IpoRow,
} from "../_shared/assistant.ts";
import { CLAUDE_MODEL } from "../_shared/claude.ts";
import { claudeClient } from "../_shared/claude-client.ts";
import { actionsFor, detectIntent } from "../_shared/drhp-chat.ts";
import { envOptional } from "../_shared/env.ts";
import { error, handleOptions, json, readJson } from "../_shared/http.ts";
import { buildIpoFacts, IPO_FACT_COLUMNS } from "../_shared/ipo-chat.ts";

const FALLBACK_BETA = "server-side-fallback-2026-07-01";
/** The whole answer, tool calls included, must be ready within this time. */
const BUDGET_MS = 100_000;
const TOOL_RESULT_CHARS = 80_000;

type Block = { type: string; id?: string; name?: string; input?: unknown; text?: string };
type Reply = { stop_reason: string | null; content: Block[]; model: string };
type Admin = ReturnType<typeof adminClient>;

Deno.serve(async (req) => {
  const opt = handleOptions(req);
  if (opt) return opt;
  if (req.method !== "POST") return error("Method not allowed", 405);

  let user: { id: string };
  try {
    user = await requireUser(req);
  } catch (e) {
    return error(e instanceof AuthError ? e.message : "Unauthorized", 401);
  }

  const body = await readJson<{ question?: unknown; history?: unknown; lang?: unknown }>(req);
  const problem = checkAssistantQuestion(body.question);
  if (problem) return error(problem, 400);
  const question = (body.question as string).trim();
  const history = cleanHistory(body.history);
  const lang = asLanguage(body.lang);
  const intent = detectIntent(question);
  const limit = Math.max(1, Number(envOptional("ASSISTANT_DAILY_LIMIT") ?? ASSISTANT_DAILY_LIMIT) || ASSISTANT_DAILY_LIMIT);
  const admin = adminClient();

  const dayAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const usedToday = async (): Promise<number> => {
    const { count } = await admin.from("assistant_chat_log").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("outcome", "answered").gte("created_at", dayAgo);
    return count ?? 0;
  };
  const tools: string[] = [];
  const log = (outcome: "answered" | "refused" | "error", answer: string | null) =>
    admin.from("assistant_chat_log").insert({ user_id: user.id, question, answer: answer?.slice(0, 6000) ?? null, outcome, tools, lang });
  const respond = async (outcome: "answered" | "refused", answer: string, ipos: IpoLink[] = []) =>
    json({ ok: true, outcome, answer, ipos, actions: outcome === "answered" ? actionsFor(intent) : [], disclaimer: ASSISTANT_DISCLAIMER, remaining: Math.max(0, limit - (await usedToday())) });

  if (isAssistantGreeting(question)) return respond("refused", ASSISTANT_GREETING);
  if (isGmpQuestion(question)) {
    await log("refused", ASSISTANT_GMP);
    return respond("refused", ASSISTANT_GMP);
  }
  if (isAssistantAdvice(question)) {
    await log("refused", ASSISTANT_REFUSAL);
    return respond("refused", ASSISTANT_REFUSAL);
  }
  if ((await usedToday()) >= limit) return error(`You have asked ${limit} questions in the last 24 hours. Please try again tomorrow.`, 429, { code: "daily_limit" });

  const apiKey = envOptional("ANTHROPIC_API_KEY");
  if (!apiKey) return error("Questions are not switched on yet (ANTHROPIC_API_KEY is not set).", 503, { code: "not_configured" });
  const client = claudeClient(apiKey);
  const model = envOptional("ANTHROPIC_MODEL") ?? CLAUDE_MODEL;

  // IPOs the tools have returned, by id, so the answer can link to the ones it names.
  const seen = new Map<string, IpoLink>();
  const messages: { role: "user" | "assistant"; content: unknown }[] = [...history.map((t) => ({ role: t.role, content: t.text })), { role: "user", content: assistantPrompt(question, todayInIndia(), lang) }];
  const started = Date.now();

  try {
    for (let round = 0; ; round++) {
      const left = BUDGET_MS - (Date.now() - started);
      if (left < 5_000) throw new Error("out of time");
      const reply = (await client.beta.messages.create(
        {
          model,
          max_tokens: 8000,
          system: ASSISTANT_SYSTEM,
          tools: ASSISTANT_TOOLS,
          messages,
          output_config: { effort: "low" },
          betas: [FALLBACK_BETA],
          fallbacks: "default",
        },
        { timeout: Math.min(45_000, left), maxRetries: 1 },
      )) as Reply;

      if (reply.stop_reason === "refusal") {
        await log("refused", ASSISTANT_REFUSAL);
        return respond("refused", ASSISTANT_REFUSAL);
      }
      if (reply.stop_reason === "tool_use") {
        if (round >= MAX_TOOL_ROUNDS) throw new Error("too many lookups");
        messages.push({ role: "assistant", content: reply.content });
        const calls = reply.content.filter((b) => b.type === "tool_use");
        const results = await Promise.all(
          calls.map(async (call) => {
            tools.push(call.name ?? "?");
            let content: string;
            try {
              content = JSON.stringify(await runTool(admin, call.name ?? "", call.input, seen));
            } catch (e) {
              content = JSON.stringify({ error: e instanceof Error ? e.message : "lookup failed" });
            }
            if (round === MAX_TOOL_ROUNDS - 1) content += "\n(No more lookups are possible. Answer now with what you have.)";
            return { type: "tool_result", tool_use_id: call.id, content: content.slice(0, TOOL_RESULT_CHARS) };
          }),
        );
        messages.push({ role: "user", content: results });
        continue;
      }

      const raw = reply.content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("").trim();
      if (!raw) throw new Error(`no answer (${reply.stop_reason ?? "empty"})`);
      const { outcome, answer } = cleanAssistantAnswer(raw);
      await log(outcome, answer);
      return respond(outcome, answer, outcome === "answered" ? linkedIpos(answer, seen) : []);
    }
  } catch (e) {
    await log("error", (e instanceof Error ? e.message : String(e)).slice(0, 500));
    return error("The assistant is busy. Please try again in a minute.", 502, { code: "model_error" });
  }
});

async function runTool(admin: Admin, name: string, input: unknown, seen: Map<string, IpoLink>): Promise<unknown> {
  const remember = (r: IpoRow) => seen.set(r.id, { slug: r.slug, name: r.display_name ?? r.name });

  if (name === "search_ipos") {
    const a = searchArgs(input);
    let q = admin.from("ipo_directory").select(SEARCH_COLUMNS);
    // The feed can lag a day, so neighbouring stages are read too and each issue is placed by its own dates below.
    const NEAR: Record<string, string[]> = { open: ["open", "upcoming", "closed"], upcoming: ["upcoming"], closed: ["closed", "open", "listed"], listed: ["listed", "closed"] };
    if (a.status) q = q.in("status", [...new Set(a.status.flatMap((st) => NEAR[st] ?? [st]))]);
    if (a.board) q = q.eq("board", a.board);
    if (a.sector) q = q.eq("sector", a.sector);
    if (a.state) q = q.ilike("state", `%${a.state}%`);
    if (a.name) {
      const like = `%${a.name.replace(/[.']/g, "%")}%`;
      q = q.or(`name.ilike.${like},display_name.ilike.${like}`);
    }
    // Keywords: companies whose description or name has one of the words (whole words, so "hospital" is not "hospitality").
    let about = new Map<string, string | null>();
    if (a.keywords?.length) {
      const likes = a.keywords.flatMap((k) => ["about", "description", "name", "display_name"].map((col) => `${col}.ilike."%${k}%"`)).join(",");
      const { data: hits, error: kwErr } = await admin.from("ipos").select("id, name, display_name, about, description").or(likes).limit(2000);
      if (kwErr) throw new Error(kwErr.message);
      const matched = ((hits ?? []) as { id: string; name: string; display_name: string | null; about: string | null; description: string | null }[]).filter((h) =>
        matchesKeywords([h.name, h.display_name, h.about, h.description].filter(Boolean).join(" \n "), a.keywords as string[]),
      );
      if (!matched.length) return { summary: { matching_ipos: 0 }, ipos: [], note: `No company in the app matches ${a.keywords.join(", ")}. Try other words.` };
      about = new Map(matched.map((h) => [h.id, whatItDoes(h.about ?? h.description)]));
      q = q.in("id", [...about.keys()].slice(0, 600));
    }
    if (a.dateFrom) q = q.gte(a.dateField, a.dateFrom);
    if (a.dateTo) q = q.lte(a.dateField, a.dateTo);
    const { data, error: err } = await q.order(a.dateField, { ascending: false, nullsFirst: false }).limit(SEARCH_SCAN);
    if (err) throw new Error(err.message);
    // A business-type search sends every match (up to 60) so the model can check each one, not just the first page.
    const today = todayInIndia().slice(0, 10);
    const clean = dedupeRows((data ?? []) as unknown as IpoRow[]).map((r) => currentStatus(r, today)).filter((r) => !a.status || (a.status as string[]).includes(String(r.status)));
    const { summary, rows } = summarise(clean, a.keywords?.length ? { ...a, limit: Math.max(a.limit, 60) } : a);
    rows.forEach(remember);
    return { summary, ipos: rows.map((r) => (a.keywords?.length ? { ...rowForModel(r), what_it_does: about.get(r.id) ?? null } : rowForModel(r))) };
  }

  if (name === "get_ipo") {
    const n = nameArg(input);
    if (!n) return { error: "Give the company name." };
    const like = `%${n.replace(/[.']/g, "%")}%`;
    const { data, error: err } = await admin.from("ipos").select(`id, slug, ${IPO_FACT_COLUMNS}`).or(`name.ilike.${like},display_name.ilike.${like}`).order("open_date", { ascending: false, nullsFirst: false }).limit(5);
    if (err) throw new Error(err.message);
    let rows = (data ?? []) as unknown as IpoRow[];
    if (!rows.length) {
      // Probably misspelled: compare with every company name and take the closest.
      const { data: all, error: allErr } = await admin.from("ipos").select("id, name, display_name").limit(5000);
      if (allErr) throw new Error(allErr.message);
      const near = closestNames(n, (all ?? []) as { id: string; name: string; display_name: string | null }[], 3);
      if (!near.length) return { found: false, note: `No IPO in the app has a name like "${n}".` };
      const { data: picked, error: pickErr } = await admin.from("ipos").select(`id, slug, ${IPO_FACT_COLUMNS}`).in("id", near.map((x) => x.id));
      if (pickErr) throw new Error(pickErr.message);
      rows = near.map((x) => ((picked ?? []) as unknown as IpoRow[]).find((p) => p.id === x.id)).filter((x): x is IpoRow => Boolean(x));
      if (!rows.length) return { found: false, note: `No IPO in the app has a name like "${n}".` };
    }
    const exact = rows.find((r) => [r.name, r.display_name].some((x) => x?.toLowerCase() === n.toLowerCase()));
    const best = currentStatus(exact ?? rows[0], todayInIndia().slice(0, 10));
    remember(best);
    const { data: dir } = await admin.from("ipo_directory").select("sector, state").eq("id", best.id).maybeSingle();
    return {
      found: true,
      company: best.display_name ?? best.name,
      sector: dir?.sector ?? null,
      state: dir?.state ?? null,
      details: buildIpoFacts(best as unknown as Record<string, unknown>),
      other_matches: rows.filter((r) => r !== best).map((r) => r.display_name ?? r.name),
    };
  }

  if (name === "sector_overview") {
    const { data, error: err } = await admin.rpc("ipo_sector_stats", { p_board: boardArg(input) ?? null });
    if (err) throw new Error(err.message);
    return { sectors: ((data ?? []) as Record<string, unknown>[]).map((s) => ({ ...s, sector: s.sector ?? "Not specified" })) };
  }

  if (name === "latest_news") {
    const a = newsArgs(input);
    let q = admin.from("news_items").select("title, source, published_at, summary, topic").eq("hidden", false);
    if (a.query) q = q.ilike("title", `%${a.query}%`);
    const { data, error: err } = await q.order("published_at", { ascending: false }).limit(a.limit);
    if (err) throw new Error(err.message);
    return { news: ((data ?? []) as Record<string, unknown>[]).map((n) => ({ ...n, summary: typeof n.summary === "string" ? n.summary.slice(0, 400) : null })) };
  }

  return { error: `Unknown tool ${name}` };
}
