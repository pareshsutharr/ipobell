// Saving and reading the sign-up answers. They are kept on the phone at once, and on the profile when the
// server accepts them; anything not yet saved on the server is sent again the next time the app opens.
import AsyncStorage from "@react-native-async-storage/async-storage";

import { boardFilter, cleanAnswers, type Answers, type OnboardingRole } from "@/features/onboarding/questions";
import { supabase } from "@/lib/supabase";

// Kept per account, so a second person signing in on the same phone starts with their own answers.
const keyFor = (userId: string | null) => `ipobell.onboarding.v1:${userId ?? "none"}`;

export interface Saved {
  role: OnboardingRole;
  answers: Answers;
  /** The person went through (or skipped) the setup for this role. */
  done: boolean;
  /** The server has these answers. */
  synced: boolean;
}

type Store = Partial<Record<OnboardingRole, Saved>>;

async function readStore(userId: string | null): Promise<Store> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    const parsed = raw ? (JSON.parse(raw) as Store) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export async function readSaved(userId: string | null, role: OnboardingRole): Promise<Saved | null> {
  const s = (await readStore(userId))[role];
  return s ? { role, answers: cleanAnswers(role, s.answers), done: Boolean(s.done), synced: Boolean(s.synced) } : null;
}

async function writeSaved(userId: string | null, saved: Saved): Promise<void> {
  const store = await readStore(userId);
  store[saved.role] = saved;
  await AsyncStorage.setItem(keyFor(userId), JSON.stringify(store)).catch(() => undefined);
}

/** True when the server does not have the profile columns for this yet (the migration has not been applied). */
function notSetUp(e: { code?: string; message?: string } | null): boolean {
  return Boolean(e && (/PGRST204|42703/.test(e.code ?? "") || /onboarding|onboarded_at|schema cache/i.test(e.message ?? "")));
}

/** Send the answers to the profile. Returns whether the server has them now. Never throws. */
async function pushToServer(userId: string, role: OnboardingRole, answers: Answers): Promise<boolean> {
  try {
    const basics: Record<string, unknown> = { id: userId };
    if (role === "business") {
      if (answers.company_name) basics.company_name = answers.company_name;
      if (answers.city) basics.city = answers.city;
      if (answers.phone) basics.phone = answers.phone;
      if (answers.name) basics.display_name = answers.name;
    }
    // each role keeps its own block, so answering as an investor never wipes the business answers
    const current = await supabase.from("profiles").select("onboarding").eq("id", userId).maybeSingle();
    if (current.error) {
      if (!notSetUp(current.error)) return false;
      // older server: keep at least the fields it does have
      if (Object.keys(basics).length > 1) await supabase.from("profiles").upsert(basics, { onConflict: "id" });
      return false;
    }
    const existing = (current.data?.onboarding && typeof current.data.onboarding === "object" ? current.data.onboarding : {}) as Record<string, unknown>;
    const { name: _name, phone: _phone, company_name: _company, city: _city, ...rest } = answers;
    const onboarding = { ...existing, [role]: rest };
    const { error } = await supabase.from("profiles").upsert({ ...basics, onboarding, onboarded_at: new Date().toISOString() }, { onConflict: "id" });
    if (error) return false;
    if (role === "investor" && answers.boards) {
      // the investor's choice of boards becomes their alert filter (they can change it in Notifications)
      await supabase.from("notification_preferences").upsert({ user_id: userId, filter_board: boardFilter(answers.boards) }, { onConflict: "user_id" });
    }
    return true;
  } catch {
    return false;
  }
}

/** Keep the answers on the phone and send them to the profile. */
export async function saveAnswers(userId: string | null, role: OnboardingRole, raw: Answers, done: boolean): Promise<Saved> {
  const answers = cleanAnswers(role, raw);
  const saved: Saved = { role, answers, done, synced: false };
  await writeSaved(userId, saved);
  if (userId) {
    saved.synced = await pushToServer(userId, role, answers);
    if (saved.synced) await writeSaved(userId, saved);
  }
  return saved;
}

/** Send again whatever the server does not have yet. Called when the app opens. */
export async function syncPending(userId: string | null): Promise<void> {
  if (!userId) return;
  const store = await readStore(userId);
  for (const role of ["business", "investor"] as OnboardingRole[]) {
    const s = store[role];
    if (s && !s.synced && Object.keys(cleanAnswers(role, s.answers)).length) {
      const ok = await pushToServer(userId, role, cleanAnswers(role, s.answers));
      if (ok) await writeSaved(userId, { ...s, role, synced: true });
    }
  }
}
