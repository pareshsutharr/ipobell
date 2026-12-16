// The owner's companies, their monthly figures and targets, kept on this phone, per account.
// Read again each time a screen is shown, so the dashboard is current after saving elsewhere.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { activeCompany, cleanName, dataKey, listCompanies, MAIN_ID, parseCompanies, type Company } from "@/features/business/companies";
import { importFromLink } from "@/features/business/importFiles";
import { KPI_INDUSTRIES, parseSelection, type IndustrySelection } from "@/features/business/industries";
import { parseMonths, type Figures, type Months } from "@/features/business/kpi";
import { mergeMonths } from "@/features/business/missing";
import { useOnboardingStatus } from "@/features/onboarding/useOnboarding";
import { useAuth } from "@/lib/auth/store";
import { useT } from "@/lib/i18n";

const INDUSTRY_KEY = "ipobell.kpi.industry.v1";
const COMPANIES_KEY = "ipobell.kpi.companies.v1";
const ACTIVE_KEY = "ipobell.kpi.active.v1";
const MONTHS_KEY = "ipobell.kpi.months.v1";
const TARGETS_KEY = "ipobell.kpi.targets.v1";
const LINK_KEY = "ipobell.kpi.link.v1";
const LOGO_KEY = "ipobell.kpi.logo.v1";
const WATCH_KEY = "ipobell.kpi.watch.v1";
/** A connected sheet is read again when the dashboard is opened and the last read is older than this. */
const SYNC_AFTER_MS = 60 * 60 * 1000;

const read = async (key: string): Promise<unknown> => {
  const raw = await AsyncStorage.getItem(key);
  return raw ? JSON.parse(raw) : null;
};
const write = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value));

/** The industry chosen for the owner's main company on this phone, or null. */
export async function readMainSelection(userId: string): Promise<IndustrySelection | null> {
  return parseSelection(await read(`${INDUSTRY_KEY}:${userId}`).catch(() => null));
}

const readOthers = async (userId: string) => parseCompanies(await read(`${COMPANIES_KEY}:${userId}`).catch(() => null));

export async function saveSelection(userId: string, companyId: string, selection: IndustrySelection): Promise<void> {
  if (companyId === MAIN_ID) return write(`${INDUSTRY_KEY}:${userId}`, selection);
  const others = await readOthers(userId);
  await write(`${COMPANIES_KEY}:${userId}`, others.map((c) => (c.id === companyId ? { ...c, selection } : c)));
}

export function setActiveCompany(userId: string, companyId: string): Promise<void> {
  return write(`${ACTIVE_KEY}:${userId}`, companyId);
}

/** Adds another company, makes it the one on screen and returns its id. */
export async function addCompany(userId: string, name: string, selection: IndustrySelection): Promise<string> {
  const others = await readOthers(userId);
  const id = `c${Date.now().toString(36)}`;
  await write(`${COMPANIES_KEY}:${userId}`, [...others, { id, name: cleanName(name) || "New company", selection }]);
  await setActiveCompany(userId, id);
  return id;
}

/** Removes a company's dashboard: its figures and targets in every industry, and the company itself. */
export async function deleteCompany(userId: string, companyId: string): Promise<void> {
  await AsyncStorage.multiRemove(KPI_INDUSTRIES.flatMap((i) => [MONTHS_KEY, TARGETS_KEY, LINK_KEY, WATCH_KEY].map((base) => dataKey(base, userId, companyId, i.value))));
  await AsyncStorage.removeItem(`${LOGO_KEY}:${userId}:${companyId}`);
  if (companyId === MAIN_ID) await AsyncStorage.removeItem(`${INDUSTRY_KEY}:${userId}`);
  else await write(`${COMPANIES_KEY}:${userId}`, (await readOthers(userId)).filter((c) => c.id !== companyId));
  await AsyncStorage.removeItem(`${ACTIVE_KEY}:${userId}`);
}

/** Adds or replaces one month, leaving the others as they are. */
export async function saveFigures(userId: string, companyId: string, industry: string, month: string, figures: Figures): Promise<void> {
  const key = dataKey(MONTHS_KEY, userId, companyId, industry);
  const months = parseMonths(await read(key).catch(() => null));
  await write(key, { ...months, [month]: figures });
}

/** Several months at once (from a file, a sheet or the missing questions); what they leave empty is kept. */
export async function saveMonths(userId: string, companyId: string, industry: string, added: Months): Promise<void> {
  const key = dataKey(MONTHS_KEY, userId, companyId, industry);
  const months = parseMonths(await read(key).catch(() => null));
  await write(key, mergeMonths(industry, months, added));
}

export interface DriveLink {
  url: string;
  syncedAt: number;
}

const readLink = async (key: string): Promise<DriveLink | null> => {
  const raw = (await read(key).catch(() => null)) as Partial<DriveLink> | null;
  return raw && typeof raw.url === "string" && typeof raw.syncedAt === "number" ? { url: raw.url, syncedAt: raw.syncedAt } : null;
};

export const saveLink = (userId: string, companyId: string, industry: string, link: DriveLink) => write(dataKey(LINK_KEY, userId, companyId, industry), link);
export const removeLink = (userId: string, companyId: string, industry: string) => AsyncStorage.removeItem(dataKey(LINK_KEY, userId, companyId, industry));

/** The sheet connected to a company, if any. */
export function useDriveLink(companyId: string, industry: string | undefined) {
  const userId = useAuth((s) => s.user?.id ?? null) ?? "none";
  const [link, setLink] = useState<DriveLink | null>(null);
  const reload = useCallback(async () => {
    setLink(industry ? await readLink(dataKey(LINK_KEY, userId, companyId, industry)) : null);
  }, [userId, companyId, industry]);
  useFocusEffect(
    useCallback(() => {
      void reload().catch(() => undefined);
    }, [reload]),
  );
  return { link, reload };
}

/** Reads the connected sheet again when the screen is opened and it is due. Returns a message if that failed. */
export function useDriveSync(companyId: string, industry: string | undefined, onUpdated: () => Promise<void>) {
  const userId = useAuth((s) => s.user?.id ?? null) ?? "none";
  const [failed, setFailed] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      setFailed(null);
      if (!industry) return;
      let on = true;
      void (async () => {
        const link = await readLink(dataKey(LINK_KEY, userId, companyId, industry));
        if (!link || Date.now() - link.syncedAt < SYNC_AFTER_MS) return;
        const result = await importFromLink(industry, link.url);
        await saveMonths(userId, companyId, industry, result.months);
        await saveLink(userId, companyId, industry, { url: link.url, syncedAt: Date.now() });
        if (on) await onUpdated();
      })().catch((e: unknown) => on && setFailed(e instanceof Error ? e.message : "Your Google sheet could not be read."));
      return () => {
        on = false;
      };
    }, [userId, companyId, industry, onUpdated]),
  );
  return failed;
}

/** A company's logo as a data: image, kept on this phone. */
export function useLogo(companyId: string) {
  const userId = useAuth((s) => s.user?.id ?? null) ?? "none";
  const key = `${LOGO_KEY}:${userId}:${companyId}`;
  const [logo, setLogo] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      let on = true;
      void AsyncStorage.getItem(key)
        .then((v) => on && setLogo(v))
        .catch(() => undefined);
      return () => {
        on = false;
      };
    }, [key]),
  );
  const save = useCallback(
    async (value: string | null) => {
      if (value === null) await AsyncStorage.removeItem(key);
      else await AsyncStorage.setItem(key, value);
      setLogo(value);
    },
    [key],
  );
  return { logo, save };
}

/** The measures an owner chose to keep at the top. */
export function useWatched(companyId: string, industry: string | undefined) {
  const userId = useAuth((s) => s.user?.id ?? null) ?? "none";
  const [watched, setWatched] = useState<string[]>([]);
  const key = industry ? dataKey(WATCH_KEY, userId, companyId, industry) : null;
  useFocusEffect(
    useCallback(() => {
      let on = true;
      void (key ? read(key) : Promise.resolve(null))
        .then((raw) => on && setWatched(Array.isArray(raw) ? raw.filter((k): k is string => typeof k === "string") : []))
        .catch(() => on && setWatched([]));
      return () => {
        on = false;
      };
    }, [key]),
  );
  const toggle = useCallback(
    (kpi: string) => {
      if (!key) return;
      const next = watched.includes(kpi) ? watched.filter((k) => k !== kpi) : [...watched, kpi];
      setWatched(next);
      void write(key, next).catch(() => undefined);
    },
    [key, watched],
  );
  return { watched, toggle };
}

/** The owner's own targets for a company's measures. */
export function useTargets(companyId: string, industry: string | undefined) {
  const userId = useAuth((s) => s.user?.id ?? null) ?? "none";
  const [targets, setTargets] = useState<Record<string, number>>({});
  const key = industry ? dataKey(TARGETS_KEY, userId, companyId, industry) : null;

  useFocusEffect(
    useCallback(() => {
      let on = true;
      void (key ? read(key) : Promise.resolve(null))
        .then((raw) => {
          const entries = raw && typeof raw === "object" ? Object.entries(raw as Record<string, unknown>) : [];
          if (on) setTargets(Object.fromEntries(entries.filter(([, v]) => typeof v === "number" && Number.isFinite(v))) as Record<string, number>);
        })
        .catch(() => undefined);
      return () => {
        on = false;
      };
    }, [key]),
  );

  const saveTarget = useCallback(
    async (kpi: string, value: number | null) => {
      if (!key) return;
      const next = { ...targets };
      if (value === null) delete next[kpi];
      else next[kpi] = value;
      await write(key, next);
      setTargets(next);
    },
    [key, targets],
  );

  return { targets, saveTarget };
}

interface Loaded {
  main: IndustrySelection | null;
  others: Company[];
  wanted: string | null;
  months: Months;
}

export function useKpiData() {
  const userId = useAuth((s) => s.user?.id ?? null) ?? "none";
  const mainName = useOnboardingStatus(userId === "none" ? null : userId, "business").saved?.answers.company_name ?? "";
  const [data, setData] = useState<Loaded>({ main: null, others: [], wanted: null, months: {} });
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    const main = parseSelection(await read(`${INDUSTRY_KEY}:${userId}`).catch(() => null));
    const others = await readOthers(userId);
    const stored = await read(`${ACTIVE_KEY}:${userId}`).catch(() => null);
    const wanted = typeof stored === "string" ? stored : null;
    const company = activeCompany(listCompanies("", main, others), wanted);
    const months = company.selection ? parseMonths(await read(dataKey(MONTHS_KEY, userId, company.id, company.selection.industry)).catch(() => null)) : {};
    return { main, others, wanted, months };
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      let on = true;
      void load()
        .then((d) => on && setData(d))
        .catch(() => undefined) // an unreadable store shows as empty
        .finally(() => on && setReady(true));
      return () => {
        on = false;
      };
    }, [load]),
  );

  const t = useT();
  const companies = listCompanies(mainName, data.main, data.others, t("myBusiness.company.my"));
  const company = activeCompany(companies, data.wanted);

  const switchCompany = useCallback(
    async (id: string) => {
      await setActiveCompany(userId, id);
      setData(await load());
    },
    [userId, load],
  );

  const removeCompany = useCallback(
    async (id: string) => {
      await deleteCompany(userId, id);
      setData(await load());
    },
    [userId, load],
  );

  const reload = useCallback(async () => setData(await load()), [load]);

  return { ready, companies, company, selection: company.selection, months: data.months, switchCompany, removeCompany, reload };
}
