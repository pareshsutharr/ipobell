// Browser push for the web app (app.beipoready.com), through Firebase Cloud Messaging: the same service that sends
// to the Android app, so the server sends to a browser token exactly as to a phone token (device_tokens, platform
// "web"). public/sw.js shows the notification and handles the tap. Phone builds use webPush.ts (inert) instead.
import { env } from "@/lib/env";

export type WebPushProblem = "not-configured" | "ios-install" | "unsupported";

const OPEN_PARAM = "push";

function iOS(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function installed(): boolean {
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Why browser alerts cannot be turned on here, or null when they can. */
export function webPushProblem(): WebPushProblem | null {
  if (!env.firebaseWeb.apiKey || !env.firebaseWeb.appId || !env.firebaseWeb.vapidKey) return "not-configured";
  const capable = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  // iPhone and iPad: push exists only in an app added to the Home Screen (iOS 16.4+).
  if (iOS() && !installed()) return "ios-install";
  return capable ? null : "unsupported";
}

export function webPermission(): "granted" | "denied" | "undetermined" {
  if (!("Notification" in window)) return "undetermined";
  return Notification.permission === "granted" ? "granted" : Notification.permission === "denied" ? "denied" : "undetermined";
}

export async function webRequestPermission(): Promise<boolean> {
  if (webPushProblem()) return false;
  return (await Notification.requestPermission()) === "granted";
}

/** The FCM token for this browser, or null when push is not possible or not allowed. */
export async function webPushToken(): Promise<string | null> {
  if (webPushProblem() || webPermission() !== "granted") return null;
  const [{ initializeApp, getApps }, messagingModule] = await Promise.all([import("firebase/app"), import("firebase/messaging")]);
  if (!(await messagingModule.isSupported())) return null;
  const app =
    getApps()[0] ??
    initializeApp({
      apiKey: env.firebaseWeb.apiKey,
      appId: env.firebaseWeb.appId,
      messagingSenderId: env.firebaseWeb.senderId,
      projectId: env.firebaseWeb.projectId,
    });
  // Our own service worker (offline + notifications), not Firebase's default firebase-messaging-sw.js.
  const registration = (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.register("/sw.js"));
  await navigator.serviceWorker.ready;
  const token = await messagingModule.getToken(messagingModule.getMessaging(app), { vapidKey: env.firebaseWeb.vapidKey, serviceWorkerRegistration: registration });
  return token || null;
}

/** A short description of this browser for the device list, e.g. "Chrome on Android". */
export function webDeviceName(): string {
  const ua = navigator.userAgent;
  const browser = /edg\//i.test(ua) ? "Edge" : /crios|chrome/i.test(ua) ? "Chrome" : /fxios|firefox/i.test(ua) ? "Firefox" : /safari/i.test(ua) ? "Safari" : "Browser";
  const os = /android/i.test(ua) ? "Android" : iOS() ? "iPhone" : /windows/i.test(ua) ? "Windows" : /mac os/i.test(ua) ? "Mac" : /linux/i.test(ua) ? "Linux" : "web";
  return `${browser} on ${os}${installed() ? " (installed app)" : ""}`;
}

/**
 * Calls back with a tapped notification's data: once for the tap that opened the app (sw.js puts it in the
 * address as ?push=…), and for every tap while the app is already open (sw.js posts it to the page).
 */
export function onWebPushOpen(handler: (data: Record<string, unknown>) => void): () => void {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get(OPEN_PARAM);
  if (raw) {
    params.delete(OPEN_PARAM);
    const rest = params.toString();
    window.history.replaceState(window.history.state, "", window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash);
    try {
      handler(JSON.parse(raw) as Record<string, unknown>);
    } catch {
      // not ours
    }
  }
  if (!("serviceWorker" in navigator)) return () => undefined;
  const onMessage = (e: MessageEvent) => {
    const msg = e.data as { type?: string; data?: Record<string, unknown> } | null;
    if (msg?.type === "push-open" && msg.data) handler(msg.data);
  };
  navigator.serviceWorker.addEventListener("message", onMessage);
  return () => navigator.serviceWorker.removeEventListener("message", onMessage);
}
