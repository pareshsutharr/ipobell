// The morning brief: a welcome page shown once a day when the app is opened, with the day's news and IPOs for
// the person's industries. Kept on this phone, per account.
import AsyncStorage from "@react-native-async-storage/async-storage";

const keyFor = (userId: string) => `ipobell.brief.v1:${userId}`;

export interface BriefState {
  /** The Indian date (YYYY-MM-DD) the brief was last shown. */
  lastShown: string | null;
  /** The person turned the daily brief off. */
  off: boolean;
}

/** Today's date in India, as YYYY-MM-DD, whatever the phone's time zone. */
export function indiaDay(now: Date = new Date()): string {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

export function shouldShowBrief(state: BriefState, today: string): boolean {
  return !state.off && state.lastShown !== today;
}

/** The first name, for the greeting: "Rakesh" from "Rakesh Shah". Guest names are not used. */
export function firstName(name: string | null | undefined): string | null {
  const n = (name ?? "").trim();
  if (!n || /^guest/i.test(n)) return null;
  return n.split(/\s+/)[0].slice(0, 24);
}

export async function readBrief(userId: string): Promise<BriefState> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    const p = raw ? (JSON.parse(raw) as Partial<BriefState>) : {};
    return { lastShown: typeof p.lastShown === "string" ? p.lastShown : null, off: p.off === true };
  } catch {
    return { lastShown: null, off: false };
  }
}

export async function writeBrief(userId: string, patch: Partial<BriefState>): Promise<void> {
  const next = { ...(await readBrief(userId)), ...patch };
  await AsyncStorage.setItem(keyFor(userId), JSON.stringify(next)).catch(() => undefined);
}

/** Marks today's brief as shown and says whether it should be shown now. */
export async function takeBrief(userId: string, now: Date = new Date()): Promise<boolean> {
  const state = await readBrief(userId);
  const today = indiaDay(now);
  if (!shouldShowBrief(state, today)) return false;
  await writeBrief(userId, { lastShown: today });
  return true;
}
