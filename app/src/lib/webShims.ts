// Web app only (app.beipoready.com). Two React Native features do nothing in a browser; this gives them a web
// version, so every screen keeps working without changes. Phone builds are untouched.
// - Alert.alert: uses the browser's own dialogs, so messages and "Delete? / Cancel" questions still work.
// - Share.share: uses the phone's share sheet where the browser has one; otherwise copies the text and says so.
import { Alert, Dimensions, Platform, Share, type AlertButton } from "react-native";

import { say } from "@/lib/wording";

/** On screens wider than WIDE_FROM, the app is a centred column this wide (see public/index.html). */
export const WEB_COLUMN = 480;
const WIDE_FROM = 600;

if (Platform.OS === "web" && typeof window !== "undefined") {
  // Laptops and tablets: screens that size things from the window width (carousels, hero images) get the column's
  // width instead, so nothing spills out of it.
  type Dims = { width: number; height: number; scale: number; fontScale: number };
  const clamp = (d: Dims): Dims => (d && d.width >= WIDE_FROM ? { ...d, width: WEB_COLUMN } : d);
  const get = Dimensions.get.bind(Dimensions);
  Dimensions.get = ((dim: "window" | "screen") => (dim === "window" ? clamp(get(dim)) : get(dim))) as typeof Dimensions.get;
  const listen = Dimensions.addEventListener.bind(Dimensions);
  Dimensions.addEventListener = ((type: "change", handler: (e: { window: Dims; screen: Dims }) => void) =>
    listen(type, (e: { window: Dims; screen: Dims }) => handler({ ...e, window: clamp(e.window) }))) as typeof Dimensions.addEventListener;

  Alert.alert = (title: string, message?: string, buttons?: AlertButton[]) => {
    const text = [title, message].filter(Boolean).join("\n\n");
    const list = buttons?.length ? buttons : [{ text: "OK" }];
    const cancel = list.find((b) => b.style === "cancel");
    const actions = list.filter((b) => b !== cancel);
    if (actions.length <= 1 && !cancel) {
      window.alert(text);
      actions[0]?.onPress?.();
      return;
    }
    // A question: OK runs the main action (the destructive one if there is one), Cancel runs cancel.
    const main = actions.find((b) => b.style === "destructive") ?? actions[actions.length - 1];
    if (window.confirm(main?.text ? `${text}\n\nOK = ${main.text}` : text)) main?.onPress?.();
    else cancel?.onPress?.();
  };

  Share.share = async (content) => {
    const c = content as { message?: string; url?: string; title?: string };
    const text = [c.message, c.url].filter(Boolean).join("\n");
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: c.title, text: c.message, url: c.url });
        return { action: Share.sharedAction, activityType: undefined };
      } catch (e) {
        if ((e as Error)?.name === "AbortError") return { action: Share.dismissedAction, activityType: undefined };
        // share sheet refused this content: fall back to copying
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      window.alert(say("shell.web.copied"));
      return { action: Share.sharedAction, activityType: undefined };
    } catch {
      window.prompt(say("shell.web.copyThis"), text);
      return { action: Share.sharedAction, activityType: undefined };
    }
  };
}
