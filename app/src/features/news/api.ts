// Reading headlines (public.news_items) and remembering the topic the user last chose.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";

import { dedupeNews, sanitizeNews, type NewsItem } from "@/features/news/news";
import { DEFAULT_TOPIC, isTopic } from "@/features/news/topics";
import { supabase } from "@/lib/supabase";

export const NEWS_PAGE = 60;
const TOPIC_KEY = "ipobell.news.topic.v1";

export class NewsNotSetUp extends Error {}

export function isNotSetUp(e: unknown): boolean {
  const err = (e ?? {}) as { code?: string; message?: string };
  return err.code === "PGRST205" || err.code === "42P01" || /news_items.*schema cache|schema cache.*news_items/i.test(String(err.message ?? ""));
}

/** Headlines of one topic, or of several together (the person's "My news"), newest first. */
export async function fetchNews(topic: string, mine: string[] = []): Promise<NewsItem[]> {
  if (topic === "mine" && mine.length === 0) return [];
  const base = supabase.from("news_items").select("id, title, source, url, published_at, image_url, kind");
  const { data, error } = await (topic === "mine" ? base.in("topic", mine) : base.eq("topic", topic)).order("published_at", { ascending: false }).limit(topic === "mine" ? NEWS_PAGE * 2 : NEWS_PAGE);
  if (error) {
    if (isNotSetUp(error)) throw new NewsNotSetUp();
    throw error;
  }
  return dedupeNews(sanitizeNews(data));
}

const STORY_COLUMNS = "id, title, source, url, published_at, image_url, kind, summary";

/** One headline with its summary, for the story page. null if it is no longer there (too old, or taken down by the team). */
export async function fetchNewsItem(id: string): Promise<NewsItem | null> {
  if (!/^\d{1,18}$/.test(id)) return null;
  const { data, error } = await supabase.from("news_items").select(STORY_COLUMNS).eq("id", id).maybeSingle();
  if (error) {
    if (isNotSetUp(error)) throw new NewsNotSetUp();
    throw error;
  }
  return sanitizeNews(data ? [data] : [])[0] ?? null;
}

export function useNewsItem(id: string | undefined) {
  return useQuery({ queryKey: ["news-item", id], queryFn: () => fetchNewsItem(id as string), enabled: Boolean(id), staleTime: 10 * 60 * 1000, retry: (count, e) => !(e instanceof NewsNotSetUp) && count < 1 });
}

export function useNews(topic: string, mine: string[] = []) {
  return useQuery({ queryKey: ["news", topic, topic === "mine" ? mine.join(",") : ""], queryFn: () => fetchNews(topic, mine), staleTime: 10 * 60 * 1000, retry: (count, e) => !(e instanceof NewsNotSetUp) && count < 1 });
}

/** The topic shown: the one asked for by the link that opened the screen, else the one chosen last time, else all IPO news. */
export function useNewsTopic(asked: string | undefined): [string, (t: string) => void] {
  const [topic, setTopic] = useState<string>(isTopic(asked) ? asked : DEFAULT_TOPIC);
  useEffect(() => {
    if (isTopic(asked)) return;
    let alive = true;
    AsyncStorage.getItem(TOPIC_KEY)
      .then((saved) => {
        if (alive && isTopic(saved)) setTopic(saved);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [asked]);
  const choose = useCallback((t: string) => {
    if (!isTopic(t)) return;
    setTopic(t);
    AsyncStorage.setItem(TOPIC_KEY, t).catch(() => undefined);
  }, []);
  return [topic, choose];
}
