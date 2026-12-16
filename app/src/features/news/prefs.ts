// "My news": the topics a person follows and whether they are told about new stories on them.
// Saved to the account (public.news_preferences) so the server can send the alerts. Pure helpers and the hooks.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { englishT, NEWS_CHIPS, topicShort } from "@/features/news/topics";
import { useUserId } from "@/lib/auth/hooks";
import type { Translate } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";

export interface NewsPrefs {
  topics: string[];
  notify: boolean;
}

export const EMPTY_PREFS: NewsPrefs = { topics: [], notify: false };
/** The chip that shows every followed topic together. Not a topic the server stores. */
export const MY_NEWS = "mine";

const KNOWN = new Set(NEWS_CHIPS.map((t) => t.key));

/** Keep only topics the app offers, once each, in the order the chips are shown. */
export function cleanTopics(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const chosen = new Set(input.filter((t): t is string => typeof t === "string" && KNOWN.has(t)));
  return NEWS_CHIPS.map((t) => t.key).filter((k) => chosen.has(k));
}

export function parsePrefs(raw: unknown): NewsPrefs {
  if (!raw || typeof raw !== "object") return EMPTY_PREFS;
  const r = raw as Record<string, unknown>;
  const topics = cleanTopics(r.topics);
  return { topics, notify: r.notify === true && topics.length > 0 };
}

export function toggleTopic(topics: string[], key: string): string[] {
  return cleanTopics(topics.includes(key) ? topics.filter((t) => t !== key) : [...topics, key]);
}

/** "Pharma, IT and 2 more" for the line under the header. */
export function followingText(topics: string[], t: Translate = englishT): string {
  const names = cleanTopics(topics).map((k) => topicShort(k, t));
  if (names.length === 0) return t("news.prefs.nothing");
  if (names.length <= 3) return names.join(", ");
  return t("news.prefs.andMore", { names: names.slice(0, 3).join(", "), n: names.length - 3 });
}

export type PrefsFailure = "not_set_up" | "offline" | "failed";
/** Why the choice was not saved, in the person's language. */
export function prefsFailureText(kind: PrefsFailure, t: Translate = englishT): string {
  return t(`news.prefs.fail.${kind}`);
}
export const PREFS_FAILURE_TEXT: Record<PrefsFailure, string> = {
  not_set_up: prefsFailureText("not_set_up"),
  offline: prefsFailureText("offline"),
  failed: prefsFailureText("failed"),
};

export function classifyPrefsError(e: unknown): PrefsFailure {
  const err = (e ?? {}) as { code?: string; message?: string };
  const msg = String(err.message ?? "");
  if (err.code === "PGRST205" || err.code === "42P01" || /news_preferences.*schema cache|schema cache.*news_preferences/i.test(msg)) return "not_set_up";
  if (/network request failed|failed to fetch|timeout/i.test(msg)) return "offline";
  return "failed";
}

export class PrefsError extends Error {
  kind: PrefsFailure;
  constructor(kind: PrefsFailure) {
    super(PREFS_FAILURE_TEXT[kind]);
    this.kind = kind;
  }
}

const key = (userId: string | null) => ["news-prefs", userId] as const;

/** The person's choice. Empty (not an error) when they have not chosen yet or the server is not ready. */
export function useNewsPrefs() {
  const userId = useUserId();
  return useQuery({
    queryKey: key(userId),
    enabled: Boolean(userId),
    staleTime: 10 * 60 * 1000,
    retry: false,
    queryFn: async (): Promise<NewsPrefs> => {
      const { data, error } = await supabase.from("news_preferences").select("topics, notify").eq("user_id", userId as string).maybeSingle();
      if (error) return EMPTY_PREFS;
      return parsePrefs(data);
    },
  });
}

export function useSaveNewsPrefs() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (next: NewsPrefs): Promise<NewsPrefs> => {
      if (!userId) throw new PrefsError("failed");
      const clean: NewsPrefs = { topics: cleanTopics(next.topics), notify: next.notify && cleanTopics(next.topics).length > 0 };
      // Change the row if there is one, otherwise create it. A single "upsert" is refused by the database,
      // because it also rewrites the user id column, which a user is not allowed to change.
      const changed = await supabase.from("news_preferences").update({ topics: clean.topics, notify: clean.notify }).eq("user_id", userId).select("user_id");
      if (changed.error) throw new PrefsError(classifyPrefsError(changed.error));
      if (!changed.data?.length) {
        const made = await supabase.from("news_preferences").insert({ user_id: userId, topics: clean.topics, notify: clean.notify });
        if (made.error) throw new PrefsError(classifyPrefsError(made.error));
      }
      return clean;
    },
    onSuccess: (saved) => qc.setQueryData<NewsPrefs>(key(userId), saved),
  });
}
