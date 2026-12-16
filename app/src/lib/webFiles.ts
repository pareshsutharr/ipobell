// Browser versions of the phone's file features, used only by the web app (app.beipoready.com):
// read a file the person chose, save a file to their downloads, and print a page (where "Save as PDF" lives).
import { Platform } from "react-native";

import { say } from "@/lib/wording";

export const isWeb = Platform.OS === "web";

/** Bytes of a file chosen with expo-document-picker or expo-image-picker in the browser. */
export async function webPickedBytes(asset: { uri: string; file?: File | null }): Promise<Uint8Array> {
  const buffer = asset.file ? await asset.file.arrayBuffer() : await (await fetch(asset.uri)).arrayBuffer();
  return new Uint8Array(buffer);
}

/** Bytes behind a blob:, data: or http(s): address in the browser. */
export async function webUriBytes(uri: string): Promise<ArrayBuffer> {
  return (await fetch(uri)).arrayBuffer();
}

/** Saves a file to the browser's downloads. */
export function webDownload(content: Uint8Array | string, name: string, mime: string): void {
  const blob = new Blob([typeof content === "string" ? content : content.slice().buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Opens the browser's print window for an HTML page; the person can print it or choose "Save as PDF". */
export function webPrintHtml(html: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    Object.assign(frame.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    if (!doc || !win) {
      frame.remove();
      reject(new Error(say("shell.web.printFailed")));
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
    // Give images (logo, charts) a moment to load before printing.
    setTimeout(() => {
      win.focus();
      win.print();
      setTimeout(() => frame.remove(), 1_000);
      resolve();
    }, 400);
  });
}
