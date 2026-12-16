// The device side of importing: choose a file, save the template, download a Google link. The native file modules
// are loaded only when used, so an installed app without them still opens the screen.
import { Platform, Share } from "react-native";

import { DATA_SHEET, driveDownloadUrl, GUIDE_SHEET, ImportError, kindOfBytes, readMonths, templateRows, type ImportResult } from "@/features/business/importData";
import { englishT } from "@/features/business/kpi";
import { fileKind, MAX_FILE_BYTES, readSheets } from "@/features/business/sheetRead";
import type { Translate } from "@/lib/i18n";
import { isWeb, webDownload, webPickedBytes } from "@/lib/webFiles";

const NEEDS_UPDATE = "Files need the latest version of the app. Please update it, or type the figures in.";

function modules() {
  try {
    return {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      picker: require("expo-document-picker") as typeof import("expo-document-picker"),
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      fs: require("expo-file-system") as typeof import("expo-file-system"),
    };
  } catch {
    throw new ImportError(NEEDS_UPDATE);
  }
}

/** null = the person closed the picker without choosing. */
// Error messages are fixed English sentences: the screen shows them with say().
export async function importFromFile(industry: string, t: Translate = englishT): Promise<(ImportResult & { name: string }) | null> {
  const { picker, fs } = modules();
  const picked = await picker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true, multiple: false });
  if (picked.canceled || !picked.assets?.length) return null;
  const asset = picked.assets[0];
  const kind = fileKind(asset.name ?? "");
  if (!kind || kind === "pdf") throw new ImportError("Please choose an Excel (.xlsx, .xls) or CSV file.");
  if (typeof asset.size === "number" && asset.size > MAX_FILE_BYTES) throw new ImportError("This file is larger than 10 MB.");
  const bytes = isWeb ? await webPickedBytes(asset) : new Uint8Array(await new fs.File(asset.uri).arrayBuffer());
  return { ...readMonths(industry, readSheets(bytes, kind), new Date(), t), name: asset.name };
}

export async function importFromLink(industry: string, link: string, t: Translate = englishT): Promise<ImportResult> {
  const url = driveDownloadUrl(link);
  if (!url) throw new ImportError("Paste a Google Sheets or Google Drive share link.");
  let bytes: Uint8Array;
  try {
    const reply = await fetch(url);
    if (!reply.ok) throw new Error(String(reply.status));
    bytes = new Uint8Array(await reply.arrayBuffer());
  } catch {
    throw new ImportError("Could not download the file. Check your internet and that the link is shared.");
  }
  if (bytes.byteLength > MAX_FILE_BYTES) throw new ImportError("This file is larger than 10 MB.");
  const kind = kindOfBytes(bytes);
  if (!kind) throw new ImportError("Google asked to sign in. In Share, set “Anyone with the link” to Viewer, then try again.");
  return readMonths(industry, readSheets(bytes, kind), new Date(), t);
}

/** Saves the blank template (always in English: its column names are what the app reads back). Returns what to
 *  tell the person, or null if they cancelled. */
export async function saveTemplate(industry: string, label: string, type: "xlsx" | "csv", t: Translate = englishT): Promise<string | null> {
  const { fs } = modules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const XLSX = require("xlsx") as typeof import("xlsx");
  const { data, guide } = templateRows(industry, new Date());
  const sheet = XLSX.utils.aoa_to_sheet(data);
  sheet["!cols"] = data[0].map((h) => ({ wch: Math.max(12, String(h).length + 2) }));
  let content: Uint8Array | string;
  if (type === "csv") content = `﻿${XLSX.utils.sheet_to_csv(sheet)}`;
  else {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, DATA_SHEET);
    const help = XLSX.utils.aoa_to_sheet(guide);
    help["!cols"] = [{ wch: 38 }, { wch: 62 }, { wch: 12 }, { wch: 14 }];
    XLSX.utils.book_append_sheet(book, help, GUIDE_SHEET);
    content = new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
  }
  const name = `BeIPOReady-${label.replace(/[^A-Za-z0-9]+/g, "-")}-template.${type}`;
  const mime = type === "csv" ? "text/csv" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  if (isWeb) {
    webDownload(content, name, mime);
    return t("myBusiness.import.downloaded", { name });
  }
  if (Platform.OS === "android") {
    let folder: InstanceType<typeof fs.Directory>;
    try {
      folder = await fs.Directory.pickDirectoryAsync();
    } catch {
      return null; // closed without choosing a folder
    }
    folder.createFile(name, mime).write(content);
    return t("myBusiness.import.saved", { name });
  }
  const file = new fs.File(fs.Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(content);
  const result = await Share.share({ url: file.uri, title: name });
  return result.action === Share.dismissedAction ? null : t("myBusiness.import.shared");
}
