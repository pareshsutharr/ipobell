"use client";

// Hide, put back or delete one forum post. The text itself can never be edited.
import { useRouter } from "next/navigation";
import { useState } from "react";

import { forumError, type PostKind } from "@/lib/forum";
import { supabaseBrowser } from "@/lib/supabase/client";

export function PostActions({ kind, id, status }: { kind: PostKind; id: string; status: "visible" | "hidden" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (what: "hide" | "show" | "delete") => {
    if (what === "delete" && !confirm(kind === "topic" ? "Delete this topic and all its replies for good? This cannot be undone." : "Delete this reply for good? This cannot be undone.")) return;
    setBusy(true);
    setError(null);
    const table = supabaseBrowser().from(kind === "topic" ? "forum_topics" : "forum_replies");
    const { error: err } = what === "delete" ? await table.delete().eq("id", id) : await table.update({ status: what === "hide" ? "hidden" : "visible", hidden_reason: "admin" }).eq("id", id);
    setBusy(false);
    if (err) return setError(forumError(err.message));
    router.refresh();
  };

  const btn = "h-8 px-3 inline-flex items-center rounded-[10px] text-[13px] border bg-white border-line-strong hover:border-ink-3 disabled:opacity-50";
  return (
    <div className="flex flex-col items-end gap-1 shrink-0">
      <div className="flex gap-2">
        {status === "visible" ? (
          <button type="button" className={`${btn} text-ink-2`} disabled={busy} onClick={() => void run("hide")}>
            Hide
          </button>
        ) : (
          <button type="button" className={`${btn} text-ink-2`} disabled={busy} onClick={() => void run("show")}>
            Put back
          </button>
        )}
        <button type="button" className={`${btn} text-red`} disabled={busy} onClick={() => void run("delete")}>
          Delete
        </button>
      </div>
      {error ? <p className="text-[12px] text-red">{error}</p> : null}
    </div>
  );
}
