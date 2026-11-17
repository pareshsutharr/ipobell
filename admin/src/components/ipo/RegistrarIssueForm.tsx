"use client";

// The registrar's own issue ID for one IPO (public.registrar_issue_refs). With it stored, the app checks
// allotment for this IPO directly; without it, the app opens the registrar's page.
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Badge, Button, Card } from "@/components/ui";
import { cleanIssueId, issueIdError, issueIdProblem } from "@/lib/registrar-issue";
import { supabaseBrowser } from "@/lib/supabase/client";

export function RegistrarIssueForm({ ipoId, ipoName, driver, registrarName, initial, setupError }: { ipoId: string; ipoName: string; driver: string; registrarName: string; initial: string | null; setupError: string | null }) {
  const router = useRouter();
  const [value, setValue] = useState(initial ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = value.trim() ? issueIdProblem(value) : null;
  const dirty = value.trim() !== (initial ?? "");

  const save = async () => {
    const id = cleanIssueId(value);
    if (!id) return setError(issueIdProblem(value));
    setBusy(true);
    setError(null);
    const { error: err } = await supabaseBrowser().from("registrar_issue_refs").upsert({ ipo_id: ipoId, driver, client_id: id, matched_name: ipoName.slice(0, 200), matched_at: new Date().toISOString() }, { onConflict: "ipo_id,driver" });
    setBusy(false);
    if (err) return setError(issueIdError(err.message));
    router.refresh();
  };

  const remove = async () => {
    if (!confirm("Remove the issue ID? The app will open the registrar's page for this IPO instead of checking directly.")) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabaseBrowser().from("registrar_issue_refs").delete().eq("ipo_id", ipoId).eq("driver", driver);
    setBusy(false);
    if (err) return setError(issueIdError(err.message));
    setValue("");
    router.refresh();
  };

  return (
    <Card className="mb-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-[17px]">Allotment check: {registrarName} issue ID</h2>
          <p className="text-ink-3 text-[13px] mt-1">
            {registrarName} identifies each IPO by its own ID. Enter it here and the app checks allotment for this IPO directly. Without it, the app opens {registrarName}&apos;s page and the user checks there. Take the ID from {registrarName}&apos;s
            allotment status page for this IPO, and make sure it is the ID of this IPO: a wrong ID gives wrong results.
          </p>
        </div>
        <Badge tone={initial ? "gold" : "navy"}>{initial ? "Direct check" : "Registrar page"}</Badge>
      </div>
      {setupError ? (
        <div className="rounded-[10px] border border-amber/30 bg-amber-soft px-4 py-3 text-[13px] mt-4">{setupError}</div>
      ) : (
        <>
          <label className="block mt-5 max-w-[320px]">
            <span className="text-[12px] text-ink-3">Issue ID</span>
            <input className="field h-10 mt-1" value={value} onChange={(e) => { setValue(e.target.value); setError(null); }} placeholder="For example 78061126051" maxLength={40} inputMode="text" autoComplete="off" spellCheck={false} />
          </label>
          {problem ? <p className="text-[12.5px] text-red mt-2">{problem}</p> : null}
          {error ? <div className="rounded-[10px] border border-red/30 bg-red-soft text-red px-4 py-3 text-[13px] mt-4">{error}</div> : null}
          <div className="mt-5 flex gap-3">
            <Button onClick={() => void save()} disabled={busy || !dirty || !value.trim() || Boolean(problem)}>
              {busy ? "Saving…" : "Save issue ID"}
            </Button>
            {initial ? (
              <Button variant="ghost" onClick={() => void remove()} disabled={busy}>
                Remove
              </Button>
            ) : null}
          </div>
        </>
      )}
    </Card>
  );
}
