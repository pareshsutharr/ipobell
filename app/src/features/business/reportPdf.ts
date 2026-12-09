// Turns the report into a PDF on the phone, to preview/print or to share. Nothing is uploaded. The native modules
// are loaded only when used, so an installed app built before them says to update instead of failing.
import { isWeb, webPrintHtml } from "@/lib/webFiles";

export class ReportError extends Error {}

const NEEDS_UPDATE = "PDF reports need the latest version of the app. Please update it.";
/** A4 at 72 points to the inch. */
const A4 = { width: 595, height: 842 };

function modules() {
  try {
    return {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      print: require("expo-print") as typeof import("expo-print"),
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      sharing: require("expo-sharing") as typeof import("expo-sharing"),
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      fs: require("expo-file-system") as typeof import("expo-file-system"),
    };
  } catch {
    throw new ReportError(NEEDS_UPDATE);
  }
}

/** Opens the phone's own preview, from which it can be printed or saved. */
export async function previewReport(html: string): Promise<void> {
  // Web: the browser's own print window, which also offers "Save as PDF".
  if (isWeb) return webPrintHtml(html);
  const { print } = modules();
  try {
    await print.printAsync({ html, ...A4 });
  } catch (e) {
    // closing the preview without printing is reported as an error on some phones
    if (!/cancel|did not complete|dismiss/i.test(String((e as Error)?.message ?? ""))) throw new ReportError("The preview could not be opened.");
  }
}

export async function shareReport(html: string, name: string): Promise<void> {
  if (isWeb) return webPrintHtml(html);
  const { print, sharing, fs } = modules();
  if (!(await sharing.isAvailableAsync())) throw new ReportError("This phone cannot share files.");
  const made = await print.printToFileAsync({ html, ...A4 });
  let uri = made.uri;
  try {
    // a readable file name instead of a random one; the original is shared if renaming is not possible
    const target = new fs.File(fs.Paths.cache, name);
    if (target.exists) target.delete();
    new fs.File(made.uri).copy(target);
    uri = target.uri;
  } catch {
    uri = made.uri;
  }
  await sharing.shareAsync(uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: name });
}
