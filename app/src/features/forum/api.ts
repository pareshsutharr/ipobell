// Reading and writing the forum through the server functions. The app never receives another person's
// account id, e-mail or phone: only the name and picture stored with the post.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";

import type { ReportReason } from "@/features/comments/comments";
import { classifyForumError, FORUM_FAILURE_TEXT, parseReplies, parseReply, parseTopic, parseTopics, REPLIES_PAGE, TOPICS_PAGE, type ForumCategory, type ForumFailure, type ForumReply, type ForumTopic } from "@/features/forum/forum";
import { supabase } from "@/lib/supabase";

export class ForumError extends Error {
  kind: ForumFailure;
  constructor(kind: ForumFailure) {
    super(FORUM_FAILURE_TEXT[kind]);
    this.name = "ForumError";
    this.kind = kind;
  }
}

export type PostKind = "topic" | "reply";

const keys = {
  topics: (category: ForumCategory | null) => ["forum-topics", category ?? "all"] as const,
  allTopics: ["forum-topics"] as const,
  topic: (id: string) => ["forum-topic", id] as const,
  replies: (id: string) => ["forum-replies", id] as const,
};

/** Topics, most recently active first, a page at a time. */
export function useForumTopics(category: ForumCategory | null) {
  return useInfiniteQuery({
    queryKey: keys.topics(category),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase.rpc("list_forum_topics", { p_category: category, p_before: pageParam, p_limit: TOPICS_PAGE });
      if (error) throw new ForumError(classifyForumError(error));
      return parseTopics(data);
    },
    getNextPageParam: (last) => (last.length === TOPICS_PAGE ? last[last.length - 1].lastActivityAt : undefined),
    staleTime: 30 * 1000,
    retry: 1,
  });
}

export function useForumTopic(id: string | undefined) {
  return useQuery({
    queryKey: keys.topic(id ?? ""),
    enabled: Boolean(id),
    staleTime: 30 * 1000,
    retry: 1,
    queryFn: async (): Promise<ForumTopic | null> => {
      const { data, error } = await supabase.rpc("get_forum_topic", { p_topic_id: id as string });
      if (error) throw new ForumError(classifyForumError(error));
      return parseTopic(Array.isArray(data) ? data[0] : data);
    },
  });
}

/** Replies of one topic, oldest first, a page at a time. */
export function useForumReplies(topicId: string | undefined) {
  return useInfiniteQuery({
    queryKey: keys.replies(topicId ?? ""),
    enabled: Boolean(topicId),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase.rpc("list_forum_replies", { p_topic_id: topicId as string, p_after: pageParam, p_limit: REPLIES_PAGE });
      if (error) throw new ForumError(classifyForumError(error));
      return parseReplies(data);
    },
    getNextPageParam: (last) => (last.length === REPLIES_PAGE ? last[last.length - 1].createdAt : undefined),
    staleTime: 30 * 1000,
    retry: 1,
  });
}

export function useAddTopic() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { category: ForumCategory; title: string; body: string }): Promise<string> => {
      const { data, error } = await supabase.rpc("add_forum_topic", { p_category: input.category, p_title: input.title, p_body: input.body });
      if (error) throw new ForumError(classifyForumError(error));
      if (typeof data !== "string" || !data) throw new ForumError("failed");
      return data;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: keys.allTopics }),
  });
}

export function useAddReply(topicId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: string): Promise<ForumReply> => {
      const { data, error } = await supabase.rpc("add_forum_reply", { p_topic_id: topicId as string, p_body: body });
      if (error) throw new ForumError(classifyForumError(error));
      const r = parseReply(Array.isArray(data) ? data[0] : data);
      if (!r) throw new ForumError("failed");
      return r;
    },
    onSuccess: (r) => {
      if (!topicId) return;
      // show it at the end of the conversation at once
      qc.setQueryData<InfiniteData<ForumReply[], string | null>>(keys.replies(topicId), (prev) => (prev ? { ...prev, pages: [...prev.pages.slice(0, -1), [...(prev.pages[prev.pages.length - 1] ?? []), r]] } : prev));
      qc.setQueryData<ForumTopic | null>(keys.topic(topicId), (t) => (t ? { ...t, replies: t.replies + 1 } : t));
      void qc.invalidateQueries({ queryKey: keys.allTopics });
    },
  });
}

export function useDeletePost(topicId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (post: { kind: PostKind; id: string }) => {
      const { error } = await supabase.rpc("delete_forum_post", { p_kind: post.kind, p_post_id: post.id });
      if (error) throw new ForumError(classifyForumError(error));
      return post;
    },
    onSuccess: (post) => {
      if (post.kind === "reply" && topicId) {
        qc.setQueryData<InfiniteData<ForumReply[], string | null>>(keys.replies(topicId), (prev) => (prev ? { ...prev, pages: prev.pages.map((p) => p.filter((r) => r.id !== post.id)) } : prev));
        qc.setQueryData<ForumTopic | null>(keys.topic(topicId), (t) => (t ? { ...t, replies: Math.max(0, t.replies - 1) } : t));
      }
      void qc.invalidateQueries({ queryKey: keys.allTopics });
    },
  });
}

export function useReportPost() {
  return useMutation({
    mutationFn: async (input: { kind: PostKind; id: string; reason: ReportReason }) => {
      const { error } = await supabase.rpc("report_forum_post", { p_kind: input.kind, p_post_id: input.id, p_reason: input.reason });
      if (error) throw new ForumError(classifyForumError(error));
    },
  });
}
