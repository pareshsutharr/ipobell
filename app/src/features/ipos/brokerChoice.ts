// The broker the person picked last, remembered on this phone only (never sent to our servers), so that
// "Invest now" can open it in one tap.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect } from "react";
import { create } from "zustand";

import { findBroker, type Broker } from "@/features/ipos/brokers";

const KEY = "ipobell.broker.v1";

interface State {
  hydrated: boolean;
  brokerId: string | null;
  hydrate: () => Promise<void>;
  save: (id: string) => void;
  forget: () => void;
}

export const useBrokerChoice = create<State>((set, get) => ({
  hydrated: false,
  brokerId: null,
  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const id = await AsyncStorage.getItem(KEY);
      // a choice made on this screen before the read finished wins
      set((s) => ({ hydrated: true, brokerId: s.brokerId ?? (findBroker(id) ? id : null) }));
    } catch {
      set({ hydrated: true });
    }
  },
  save: (id) => {
    if (!findBroker(id)) return;
    set({ brokerId: id });
    AsyncStorage.setItem(KEY, id).catch(() => undefined);
  },
  forget: () => {
    set({ brokerId: null });
    AsyncStorage.removeItem(KEY).catch(() => undefined);
  },
}));

/** The saved broker, or null. Reads the saved choice the first time any screen asks. */
export function useSavedBroker(): Broker | null {
  const id = useBrokerChoice((s) => s.brokerId);
  const hydrate = useBrokerChoice((s) => s.hydrate);
  useEffect(() => {
    void hydrate();
  }, [hydrate]);
  return findBroker(id);
}
