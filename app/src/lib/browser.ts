// Opening a web page inside the app: Chrome Custom Tabs on Android, the Safari sheet on iPhone. The person stays
// in the app and comes back with one tap. The page is the site's own, shown by the phone's browser engine.
import { Linking } from "react-native";
import * as WebBrowser from "expo-web-browser";

import { track } from "@/lib/analytics";

/** Open `url` inside the app and record the click. Falls back to the phone's browser if the in-app one is not available. */
export async function openInApp(url: string, label?: string, toolbarColor?: string): Promise<void> {
  if (!/^https:\/\//i.test(url)) return;
  let host: string | undefined;
  try {
    host = new URL(url).host.replace(/^www\./, "");
  } catch {
    host = undefined;
  }
  track("external_link", { url, host, label, in_app: true });
  try {
    await WebBrowser.openBrowserAsync(url, { toolbarColor, enableBarCollapsing: true, showTitle: true });
  } catch {
    await Linking.openURL(url).catch(() => undefined);
  }
}
