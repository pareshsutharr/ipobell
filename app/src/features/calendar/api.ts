import { useQuery } from "@tanstack/react-query";

import { rangeFilter, type CalendarIpo } from "@/features/calendar/calendar";
import { supabase } from "@/lib/supabase";

const COLUMNS = "id, slug, name, display_name, board, sub_type, logo_url, status, open_date, close_date, allotment_date, refund_date, credit_to_demat_date, listing_date";

/** IPOs with any dated step between two dates (the days a month view shows). */
export function useCalendarIpos(start: string, end: string) {
  return useQuery({
    queryKey: ["ipo-calendar", start, end],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.from("ipos").select(COLUMNS).or(rangeFilter(start, end)).order("open_date", { ascending: true, nullsFirst: false }).limit(400);
      if (error) throw error;
      return (data ?? []) as unknown as CalendarIpo[];
    },
  });
}
