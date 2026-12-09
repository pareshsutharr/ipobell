// Benchmarks the team has published. If there are none, or they cannot be read, the temporary figures are used.
// Only the industry is asked for: no figure of the owner's leaves the phone.
import { useQuery } from "@tanstack/react-query";

import { benchmarksFor, parseBenchmarks, type Benchmark } from "@/features/business/benchmarks";
import { TEMPORARY_BENCHMARKS } from "@/features/business/benchmarkSeed";
import { supabase } from "@/lib/supabase";

async function fetchTeam(industry: string): Promise<Benchmark[]> {
  const { data, error } = await supabase.from("kpi_benchmarks").select("industry, kpi, low, high, source_name, source_url, period").eq("industry", industry);
  if (error) throw new Error(error.message);
  return parseBenchmarks(data);
}

export function useBenchmarks(industry: string): Benchmark[] {
  const { data } = useQuery({ queryKey: ["kpi-benchmarks", industry], queryFn: () => fetchTeam(industry), staleTime: 30 * 60 * 1000, retry: 0 });
  return benchmarksFor(industry, data ?? [], TEMPORARY_BENCHMARKS);
}
