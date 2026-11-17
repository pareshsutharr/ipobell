import { useEffect, useState } from "react";

import { progress, type OnboardingRole } from "@/features/onboarding/questions";
import { readSaved, type Saved } from "@/features/onboarding/store";

/** What the person has answered for a role, read from the phone. `loaded` is false until it has been read. */
export function useOnboardingStatus(userId: string | null, role: OnboardingRole | null, refreshKey: unknown = null): { loaded: boolean; saved: Saved | null; complete: boolean; answered: number; total: number } {
  // the result is kept with the request it answers, so a change of account or role never shows the old answers
  const [state, setState] = useState<{ key: string; saved: Saved | null } | null>(null);
  const key = `${userId ?? "none"}:${role ?? ""}:${String(refreshKey)}`;
  useEffect(() => {
    if (!role) return;
    let alive = true;
    void readSaved(userId, role).then((saved) => {
      if (alive) setState({ key, saved });
    });
    return () => {
      alive = false;
    };
  }, [userId, role, key]);
  const loaded = !role || state?.key === key || (state !== null && state.key.startsWith(`${userId ?? "none"}:${role}:`));
  const saved = role && state && state.key.startsWith(`${userId ?? "none"}:${role}:`) ? state.saved : null;
  const p = role ? progress(role, saved?.answers ?? {}) : { answered: 0, total: 0, complete: false };
  return { loaded, saved, ...p };
}
