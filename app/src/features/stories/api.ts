// Reading what the stories show, and remembering which ones this person has already seen (on this device).
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { create } from "zustand";

import { readMainSelection } from "@/features/business/useKpi";
import { fetchIpos, fetchIposBySector } from "@/features/ipos/api";
import type { IpoListItem } from "@/features/ipos/types";
import { fetchNews } from "@/features/news/api";
import { useOnboardingStatus } from "@/features/onboarding/useOnboarding";
import { buildGroups, sectorOfTopic, storyTopic, type StoryGroup } from "@/features/stories/stories";
import { useUserId } from "@/lib/auth/hooks";

const SEEN_KEY = "ipobell.stories.seen.v1";
/** Old ids drop off; news is kept for 21 days, so a few hundred covers it. */
const SEEN_CAP = 400;

const safe = <T,>(p: Promise<T[]>): Promise<T[]> => p.catch(() => []);

async function ipoPair(sector: string | null): Promise<{ sectorIpos: IpoListItem[]; otherIpos: IpoListItem[] }> {
  const inSector = sector
    ? await Promise.all([safe(fetchIposBySector(sector, "open", 0, 6).then((p) => p.rows)), safe(fetchIposBySector(sector, "upcoming", 0, 6).then((p) => p.rows))]).then(([a, b]) => [...a, ...b])
    : [];
  if (inSector.length) return { sectorIpos: inSector, otherIpos: [] };
  const [open, upcoming] = await Promise.all([safe(fetchIpos("open", { limit: 6 })), safe(fetchIpos("upcoming", { limit: 6 }))]);
  return { sectorIpos: [], otherIpos: [...open, ...upcoming] };
}

/** The owner's news topic, from the sector they gave at sign-up or the industry of their dashboard. */
export function useStoryTopic(): { topic: string | null; ready: boolean } {
  const userId = useUserId();
  const onboarding = useOnboardingStatus(userId, "business");
  const selection = useQuery({ queryKey: ["stories", "selection", userId], queryFn: () => (userId ? readMainSelection(userId) : null), staleTime: 60_000 });
  const topic = storyTopic({ sector: onboarding.saved?.answers.sector as string | undefined, industry: selection.data?.industry, category: selection.data?.category });
  return { topic, ready: onboarding.loaded && !selection.isLoading };
}

/** The rings for this owner. Each part that fails is just left out; "Ask us" is always there. */
export function useStories(): { groups: StoryGroup[]; topic: string | null; loading: boolean } {
  const { topic, ready } = useStoryTopic();
  const q = useQuery({
    queryKey: ["stories", topic],
    enabled: ready,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const [industryNews, smeNews, ipos] = await Promise.all([topic ? safe(fetchNews(topic)) : Promise.resolve([]), safe(fetchNews("sme")), ipoPair(sectorOfTopic(topic))]);
      return buildGroups({ topic, industryNews, smeNews, ...ipos, now: new Date() });
    },
  });
  return { groups: q.data ?? [], topic, loading: !ready || q.isLoading };
}

interface SeenState {
  seen: Set<string>;
  loaded: boolean;
  load: () => void;
  mark: (id: string) => void;
}

export const useSeenStories = create<SeenState>((set, get) => ({
  seen: new Set(),
  loaded: false,
  load: () => {
    if (get().loaded) return;
    set({ loaded: true });
    AsyncStorage.getItem(SEEN_KEY)
      .then((raw) => {
        const ids = raw ? (JSON.parse(raw) as unknown) : [];
        if (Array.isArray(ids)) set({ seen: new Set([...ids.filter((x): x is string => typeof x === "string"), ...get().seen]) });
      })
      .catch(() => undefined);
  },
  mark: (id) => {
    if (id === "ask" || get().seen.has(id)) return;
    const next = new Set(get().seen);
    next.add(id);
    set({ seen: next });
    AsyncStorage.setItem(SEEN_KEY, JSON.stringify([...next].slice(-SEEN_CAP))).catch(() => undefined);
  },
}));

/** The ids already seen, read from the device the first time it is asked for. */
export function useSeen(): ReadonlySet<string> {
  const { seen, load } = useSeenStories();
  useEffect(load, [load]);
  return seen;
}
