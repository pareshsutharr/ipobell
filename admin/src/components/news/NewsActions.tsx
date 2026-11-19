"use client";

// Hide one headline from the app, or put it back. The headline and its link can never be edited.
import { useRouter } from "next/navigation";
import { useState } from "react";

import { newsError } from "@/lib/news";
import { supabaseBrowser } from "@/lib/supabase/client";

export function NewsActions({ id, hidden }: { id: number; hidden: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    const { error: err } = await supabaseBrowser().from("news_items").update({ hidden: !hidden }).eq("id", id);
    setBusy(false);
    if (err) return setError(newsError(err.message));
    router.refresh();
  };

  return (
    <div className="flex flex-col items-end gap-1 shrink-0">
      <button type="button" className="h-8 px-3 inline-flex items-center rounded-[10px] text-[13px] border bg-white border-line-strong hover:border-ink-3 disabled:opacity-50 text-ink-2" disabled={busy} onClick={() => void run()}>
        {hidden ? "Put back" : "Hide"}
      </button>
      {error ? <p className="text-[12px] text-red">{error}</p> : null}
    </div>
  );
}
