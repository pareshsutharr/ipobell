"use client";

// Editor for public.kpi_benchmarks: one row per industry measure. Each row saves on its own.
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Badge, Button, Card } from "@/components/ui";
import { draftProblem, INDUSTRIES, type BenchmarkDraft, type Measure } from "@/lib/benchmarks";
import { dateTime } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";

export interface BenchmarkRow {
  industry: string;
  kpi: string;
  low: number;
  high: number;
  source_name: string;
  source_url: string | null;
  period: string | null;
  published: boolean;
  updated_at: string;
}

function Row({ industry, measure, saved }: { industry: string; measure: Measure; saved?: BenchmarkRow }) {
  const router = useRouter();
  const [draft, setDraft] = useState<BenchmarkDraft>({
    low: saved ? String(saved.low) : "",
    high: saved ? String(saved.high) : "",
    source_name: saved?.source_name ?? "",
    source_url: saved?.source_url ?? "",
    period: saved?.period ?? "",
    published: saved?.published ?? false,
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (patch: Partial<BenchmarkDraft>) => {
    setMessage(null);
    setDraft((d) => ({ ...d, ...patch }));
  };

  const save = async () => {
    const problem = draftProblem(draft);
    if (problem) return setMessage({ ok: false, text: problem });
    setBusy(true);
    const { error } = await supabaseBrowser().from("kpi_benchmarks").upsert(
      {
        industry,
        kpi: measure.key,
        low: Number(draft.low),
        high: Number(draft.high),
        source_name: draft.source_name.trim(),
        source_url: draft.source_url.trim() || null,
        period: draft.period.trim() || null,
        published: draft.published,
      },
      { onConflict: "industry,kpi" },
    );
    setBusy(false);
    setMessage(error ? { ok: false, text: error.message } : { ok: true, text: "Saved." });
    if (!error) router.refresh();
  };

  const remove = async () => {
    if (!window.confirm(`Remove the benchmark for ${measure.label}?`)) return;
    setBusy(true);
    const { error } = await supabaseBrowser().from("kpi_benchmarks").delete().eq("industry", industry).eq("kpi", measure.key);
    setBusy(false);
    if (error) return setMessage({ ok: false, text: error.message });
    set({ low: "", high: "", source_name: "", source_url: "", period: "", published: false });
    router.refresh();
  };

  return (
    <div className="border-t border-line py-4 first:border-0 first:pt-0">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="font-medium">{measure.label}</span>
        <span className="text-[12px] text-ink-3">{measure.unit}</span>
        {saved ? <Badge tone={saved.published ? "green" : "amber"}>{saved.published ? "Published" : "Draft"}</Badge> : <Badge>Not set</Badge>}
        {saved ? <span className="text-[12px] text-ink-3 ml-auto">Last changed {dateTime(saved.updated_at)}</span> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-2">
        <input aria-label={`${measure.label}: low`} placeholder="Low" type="number" step="any" className="field h-9 w-[100px] num" value={draft.low} onChange={(e) => set({ low: e.target.value })} />
        <input aria-label={`${measure.label}: high`} placeholder="High" type="number" step="any" className="field h-9 w-[100px] num" value={draft.high} onChange={(e) => set({ high: e.target.value })} />
        <input aria-label={`${measure.label}: source`} placeholder="Source (report or body)" className="field h-9 w-[240px]" value={draft.source_name} onChange={(e) => set({ source_name: e.target.value })} />
        <input aria-label={`${measure.label}: link`} placeholder="https://…" className="field h-9 w-[240px]" value={draft.source_url} onChange={(e) => set({ source_url: e.target.value })} />
        <input aria-label={`${measure.label}: period`} placeholder="Period, e.g. FY2026" className="field h-9 w-[150px]" value={draft.period} onChange={(e) => set({ period: e.target.value })} />
        <label className="inline-flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={draft.published} onChange={(e) => set({ published: e.target.checked })} /> Publish
        </label>
        <Button size="sm" onClick={() => void save()} disabled={busy}>
          Save
        </Button>
        {saved ? (
          <Button size="sm" variant="danger" onClick={() => void remove()} disabled={busy}>
            Remove
          </Button>
        ) : null}
      </div>
      {message ? <p className={`text-[13px] mt-2 ${message.ok ? "text-green" : "text-red"}`}>{message.text}</p> : null}
    </div>
  );
}

export function BenchmarksEditor({ rows }: { rows: BenchmarkRow[] }) {
  const [industry, setIndustry] = useState(INDUSTRIES[0].value);
  const current = INDUSTRIES.find((i) => i.value === industry) ?? INDUSTRIES[0];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {INDUSTRIES.map((i) => (
          <Button key={i.value} size="sm" variant={i.value === industry ? "primary" : "secondary"} onClick={() => setIndustry(i.value)}>
            {i.label} ({rows.filter((r) => r.industry === i.value && r.published).length})
          </Button>
        ))}
      </div>
      <Card>
        {current.measures.map((measure) => (
          <Row key={`${industry}:${measure.key}`} industry={industry} measure={measure} saved={rows.find((r) => r.industry === industry && r.kpi === measure.key)} />
        ))}
      </Card>
    </div>
  );
}
