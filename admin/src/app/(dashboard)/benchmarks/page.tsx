import { BenchmarksEditor, type BenchmarkRow } from "@/components/benchmarks/BenchmarksEditor";
import { ErrorBanner, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Benchmarks" };

export default async function BenchmarksPage() {
  await requireAdmin();
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from("kpi_benchmarks").select("industry, kpi, low, high, source_name, source_url, period, published, updated_at");
  const missingTable = error && /kpi_benchmarks|schema cache/i.test(error.message);

  return (
    <>
      <PageHeader title="Industry benchmarks" subtitle="The typical ranges a business owner's dashboard compares against. Only published rows reach the app." />
      <ErrorBanner message={missingTable ? "Benchmarks are not set up in the database yet. Apply the migration 20261202000100_kpi_benchmarks.sql." : (error?.message ?? null)} />
      {error ? null : <BenchmarksEditor rows={(data ?? []) as BenchmarkRow[]} />}
    </>
  );
}
