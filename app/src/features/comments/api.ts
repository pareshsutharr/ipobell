// Reading and writing IPO comments through the server functions. The app never receives another person's
// account id, e-mail or phone: only the name and picture stored with the comment.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";

import { classifyCommentError, COMMENT_FAILURE_TEXT, PAGE_SIZE, parseComment, parseComments, type Comment, type CommentFailure, type ReportReason } from "@/features/comments/comments";
import { supabase } from "@/lib/supabase";

export class CommentError extends Error {
  kind: CommentFailure;
  constructor(kind: CommentFailure) {
    super(COMMENT_FAILURE_TEXT[kind]);
    this.name = "CommentError";
    this.kind = kind;
  }
}

const keys = {
  list: (ipoId: string) => ["ipo-comments", ipoId] as const,
  count: (ipoId: string) => ["ipo-comment-count", ipoId] as const,
};

async function fetchPage(ipoId: string, before: string | null): Promise<Comment[]> {
  const { data, error } = await supabase.rpc("list_ipo_comments", { p_ipo_id: ipoId, p_before: before, p_limit: PAGE_SIZE });
  if (error) throw new CommentError(classifyCommentError(error));
  return parseComments(data);
}

/** Comments of one IPO, newest first, a page at a time. */
export function useComments(ipoId: string | undefined) {
  return useInfiniteQuery({
    queryKey: keys.list(ipoId ?? ""),
    enabled: Boolean(ipoId),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => fetchPage(ipoId as string, pageParam),
    getNextPageParam: (last) => (last.length === PAGE_SIZE ? last[last.length - 1].createdAt : undefined),
    staleTime: 30 * 1000,
    retry: 1,
  });
}

/** How many comments an IPO has, for the icon. Quietly gives nothing if comments are not on the server yet. */
export function useCommentCount(ipoId: string | undefined) {
  return useQuery({
    queryKey: keys.count(ipoId ?? ""),
    enabled: Boolean(ipoId),
    staleTime: 60 * 1000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("ipo_comment_count", { p_ipo_id: ipoId as string });
      return error || typeof data !== "number" ? null : data;
    },
  });
}

export function usePostComment(ipoId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: string) => {
      const { data, error } = await supabase.rpc("add_ipo_comment", { p_ipo_id: ipoId as string, p_body: body });
      if (error) throw new CommentError(classifyCommentError(error));
      const c = parseComment(Array.isArray(data) ? data[0] : data);
      if (!c) throw new CommentError("failed");
      return c;
    },
    onSuccess: (c) => {
      if (!ipoId) return;
      // show it at the top at once
      qc.setQueryData<InfiniteData<Comment[], string | null>>(keys.list(ipoId), (prev) => (prev ? { ...prev, pages: [[c, ...(prev.pages[0] ?? [])], ...prev.pages.slice(1)] } : prev));
      qc.setQueryData<number | null>(keys.count(ipoId), (n) => (typeof n === "number" ? n + 1 : 1));
    },
  });
}

export function useDeleteComment(ipoId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("delete_ipo_comment", { p_comment_id: id });
      if (error) throw new CommentError(classifyCommentError(error));
      return id;
    },
    onSuccess: (id) => {
      if (!ipoId) return;
      qc.setQueryData<InfiniteData<Comment[], string | null>>(keys.list(ipoId), (prev) => (prev ? { ...prev, pages: prev.pages.map((p) => p.filter((c) => c.id !== id)) } : prev));
      void qc.invalidateQueries({ queryKey: keys.count(ipoId) });
    },
  });
}

export function useReportComment() {
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: ReportReason }) => {
      const { error } = await supabase.rpc("report_ipo_comment", { p_comment_id: id, p_reason: reason });
      if (error) throw new CommentError(classifyCommentError(error));
    },
  });
}
