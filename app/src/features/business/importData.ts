// Monthly figures from a spreadsheet: the format for each industry, the template, reading a filled sheet and
// turning a Google link into a download. Pure: no network, no files.
import { englishT, figuresProblem, KPI_SETS, monthKey, monthLabel, QUESTIONS, shiftMonth, type Figures, type KpiInput, type Months } from "@/features/business/kpi";
import type { Translate } from "@/lib/i18n";
import type { Cell, Sheet } from "@/features/business/sheetParse";

export const DATA_SHEET = "Data";
export const GUIDE_SHEET = "Guide";

const UNIT_WORD: Record<KpiInput["unit"], string> = { count: "number", rupees: "₹", lakh: "₹ lakh" };

export interface Column {
  key: string;
  /** Exactly as written in the template's first row. */
  header: string;
  label: string;
  unit: string;
  question: string;
  optional: boolean;
}

export function columnsFor(industry: string): Column[] {
  return (KPI_SETS[industry]?.inputs ?? []).map((i) => ({
    key: i.key,
    header: `${i.label} (${UNIT_WORD[i.unit]})`,
    label: i.label,
    unit: UNIT_WORD[i.unit],
    question: QUESTIONS[industry][i.key],
    optional: Boolean(i.optional),
  }));
}

export const FORMAT_RULES = [
  "File types: Excel (.xlsx, .xls) or CSV, up to 10 MB.",
  "The first row holds the column names. Keep them as in the template; order does not matter.",
  "One row for each month. Month can be written as Nov 2026 or 2026-11.",
  "Columns marked ₹ lakh take lakhs: write 12.5 for ₹12,50,000.",
  "Leave a cell empty if you do not know it. Do not write totals or notes in the sheet.",
  "Figures in your file replace the same figures in the app. Anything the file leaves empty is kept, and the app asks you for what is still missing.",
];

/** The template: a Data sheet with the last six months ready to fill, and a Guide sheet explaining each column. */
export function templateRows(industry: string, today: Date): { data: Cell[][]; guide: Cell[][] } {
  const columns = columnsFor(industry);
  const last = shiftMonth(monthKey(today), -1);
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(last, i - 5));
  return {
    data: [["Month", ...columns.map((c) => c.header)], ...months.map((m) => [`${monthLabel(m, true)} ${m.slice(0, 4)}`, ...columns.map(() => null)])],
    guide: [["Column", "What to enter", "Unit", "Needed?"], ["Month", "The month the figures are for", "Nov 2026", "Yes"], ...columns.map((c) => [c.header, c.question, c.unit, c.optional ? "Optional" : "Recommended"]), [], ["Rules"], ...FORMAT_RULES.map((r) => [r])],
  };
}

const NAMES = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "Nov 2026", "November-26", "2026-11", "11/2026" or a date cell → "2026-11". */
export function monthOfCell(cell: Cell): string | null {
  const make = (y: number, m: number) => (m >= 1 && m <= 12 && y >= 2000 && y <= 2100 ? `${y}-${String(m).padStart(2, "0")}` : null);
  if (cell instanceof Date) {
    // spreadsheet dates are midnight at the start of the day; half a day's slack keeps the month in any time zone
    const d = new Date(cell.getTime() + 12 * 3600 * 1000);
    return Number.isNaN(d.getTime()) ? null : make(d.getUTCFullYear(), d.getUTCMonth() + 1);
  }
  if (typeof cell !== "string") return null;
  const s = cell.trim().toLowerCase();
  let m = /^(\d{4})[-/](\d{1,2})$/.exec(s);
  if (m) return make(Number(m[1]), Number(m[2]));
  m = /^(\d{1,2})[-/](\d{4})$/.exec(s);
  if (m) return make(Number(m[2]), Number(m[1]));
  m = /^([a-z]{3,9})[\s\-/,']+(\d{2}|\d{4})$/.exec(s);
  if (!m) return null;
  const month = NAMES.indexOf(m[1].slice(0, 3)) + 1;
  return month ? make(m[2].length === 2 ? 2000 + Number(m[2]) : Number(m[2]), month) : null;
}

/** A number as typed in a sheet: commas, ₹ and spaces allowed. null = empty, NaN = not a number. */
export function numberOfCell(cell: Cell): number | null {
  if (typeof cell === "number") return Number.isFinite(cell) ? cell : NaN;
  if (cell === null || cell === undefined) return null;
  const s = String(cell).replace(/[₹,\s]/g, "");
  if (s === "" || s === "-" || s === "—") return null;
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

const plain = (v: Cell) => String(v ?? "").toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]/g, "");

export interface ImportResult {
  months: Months;
  /** Rows or cells that were left out, as sentences. */
  problems: string[];
  /** Column names in the file that the industry does not use. */
  ignored: string[];
}

export class ImportError extends Error {}

/** Reads the first sheet that has a Month column and at least one column of this industry. Column names are
 *  matched in English, as written in the template; `t` only words the problems found. */
export function readMonths(industry: string, sheets: Sheet[], today: Date, t: Translate = englishT): ImportResult {
  const columns = columnsFor(industry);
  const byName = new Map(columns.flatMap((c) => [[plain(c.label), c.key] as const, [plain(c.key), c.key] as const]));
  const ordered = [...sheets].sort((a, b) => Number(b.name === DATA_SHEET) - Number(a.name === DATA_SHEET));
  for (const sheet of ordered) {
    if (sheet.name === GUIDE_SHEET) continue;
    const at = sheet.rows.slice(0, 10).findIndex((r) => r.some((c) => plain(c) === "month") && r.some((c) => byName.has(plain(c))));
    if (at < 0) continue;
    const head = sheet.rows[at];
    const monthColumn = head.findIndex((c) => plain(c) === "month");
    const used = head.map((c, i) => ({ i, key: byName.get(plain(c)), name: String(c ?? "").trim() }));
    const ignored = used.filter((u) => u.i !== monthColumn && !u.key && u.name).map((u) => u.name);
    const months: Months = {};
    const problems: string[] = [];
    const current = monthKey(today);
    for (const row of sheet.rows.slice(at + 1)) {
      const figures: Figures = {};
      const bad: string[] = [];
      for (const u of used) {
        if (!u.key) continue;
        const n = numberOfCell(row[u.i]);
        if (n === null) continue;
        if (Number.isNaN(n)) bad.push(u.name);
        else figures[u.key] = n;
      }
      const empty = !Object.keys(figures).length && !bad.length;
      if (empty) continue;
      const month = monthOfCell(row[monthColumn]);
      if (!month) problems.push(t("myBusiness.import.badMonth", { cell: String(row[monthColumn] ?? "") }));
      else if (month > current) problems.push(t("myBusiness.import.future", { month: monthLabel(month, false, t) }));
      else if (bad.length) problems.push(t("myBusiness.import.notNumber", { month: monthLabel(month, false, t), columns: bad.join(", ") }));
      else {
        const wrong = figuresProblem(industry, figures, t);
        if (wrong) problems.push(t("myBusiness.import.leftOut", { month: monthLabel(month, false, t), problem: wrong }));
        else months[month] = figures;
      }
    }
    return { months, problems, ignored };
  }
  throw new ImportError("No sheet has a Month column with your industry's columns. Download the template and fill it in.");
}

/** The download address for a Google Sheets or Google Drive share link. null = not such a link. */
export function driveDownloadUrl(link: string): string | null {
  const s = link.trim();
  let m = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/.exec(s);
  if (m) return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=xlsx`;
  m = /^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=download&)?id=)([A-Za-z0-9_-]{20,})/.exec(s);
  return m ? `https://drive.google.com/uc?export=download&id=${m[1]}` : null;
}

/** What the downloaded bytes are, from how they start. null = a web page, so the file is not shared openly. */
export function kindOfBytes(bytes: Uint8Array): "xlsx" | "xls" | "csv" | null {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return "xlsx";
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) return "xls";
  const start = String.fromCharCode(...bytes.subarray(0, 200)).replace(/^[\sï»¿]+/, "");
  return start.startsWith("<") ? null : "csv";
}
