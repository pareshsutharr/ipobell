# Web app (PWA) — app.beipoready.com

The same Expo code as the Android app, built for the browser. People open `https://app.beipoready.com`;
on a phone they can add it to the home screen, where it opens full screen with the app icon. On a laptop it shows
as a phone-width column in the middle of the page.

## Build

```bash
cd app
npm run build:web          # → app/dist-web/  (plain static files, upload these)
```

`dist-web/` holds `index.html`, `manifest.webmanifest`, `sw.js` (offline + install), `icons/`, `_expo/` and `assets/`.
Every address is the same `index.html`; the server sends it for any path that is not a file.

The PWA files live in `app/public/` (page template, manifest, service worker, icons) and are copied into every build.
After changing `public/sw.js`, raise `VERSION` in it so installed apps drop their old cache.

## First time on the VPS

1. **DNS**: an `A` record `app.beipoready.com` → the VPS IP address.
2. **Web folder**: `sudo mkdir -p /var/www/app.beipoready.com && sudo chown $USER /var/www/app.beipoready.com`
3. **nginx**: install [`deploy/web/app.beipoready.com.conf`](../deploy/web/app.beipoready.com.conf) (the steps are at the top of the file).
4. **HTTPS**: `sudo certbot --nginx -d app.beipoready.com`. Install and offline use need HTTPS.
5. **Supabase → Authentication → URL configuration → Redirect URLs**: add `https://app.beipoready.com/auth/callback`.
   Google sign-in, email confirmation and password reset return there on the web.
6. **The website**: link to `https://app.beipoready.com` (for example "Open the app" / "Install the app").

## Each release

```bash
DEPLOY_HOST=user@your-vps-ip ./deploy/web/deploy.sh   # from your computer, over SSH
./deploy/web/deploy.sh --local                         # or on the VPS itself
```

[`deploy/web/deploy.sh`](../deploy/web/deploy.sh) installs packages, builds, checks the build and copies it to
`/var/www/app.beipoready.com`. It needs `app/.env` (the `EXPO_PUBLIC_*` values) where it runs; that file is not in git.

Installed apps pick up the new release the next time they are opened.

## What differs from the phone app

| Feature | Web |
|---|---|
| Google sign-in | Full-page redirect to Google and back to `/auth/callback` (`src/lib/auth/store.ts`) |
| Add to calendar | Downloads an `.ics` file |
| Excel template, PDF report | Download / the browser's print window ("Save as PDF") (`src/lib/webFiles.ts`) |
| Choosing a file or photo | The browser's file picker |
| Pop-up messages, Share | The browser's dialogs; Share uses the phone's share sheet, or copies the text (`src/lib/webShims.ts`) |
| Laptops and tablets | A 480 px column in the middle (`public/index.html` + `src/lib/webShims.ts`) |
| Links into shared pages | Open in the IPOs tab (investors) or Get Listed (business owners) (`src/app/(tabs)/_layout.tsx`) |
| Push notifications | Firebase web push, shown by `public/sw.js` (`src/lib/notifications/webPush.web.ts`). See below. On iPhone it works only from the installed app (iOS 16.4+). |
| Install | "Get the app" card: one tap on Android Chrome; Share → Add to Home Screen on iPhone |

## Browser notifications

The same server senders that reach Android reach the browser: a browser that turns on alerts saves a `web` row in
`device_tokens`, and FCM delivers to it. Tapping a notification opens the IPO, news story or screen it is about.

To turn it on, set these in `app/.env` on the machine that builds (all from Firebase → Project settings → the
"Be IPO Ready Web" app; the last from Cloud Messaging → Web Push certificates → Generate key pair):

```
EXPO_PUBLIC_FIREBASE_WEB_API_KEY=...
EXPO_PUBLIC_FIREBASE_WEB_APP_ID=...
EXPO_PUBLIC_FIREBASE_SENDER_ID=...
EXPO_PUBLIC_FIREBASE_PROJECT_ID=ipobell
EXPO_PUBLIC_FIREBASE_VAPID_KEY=...
```

Then rebuild and deploy. Until `EXPO_PUBLIC_FIREBASE_VAPID_KEY` is set, the Notifications screen says browser alerts are
coming soon, and choices are still saved. Run `supabase/deploy.sh` once as well, so web pushes go out with high
urgency and a 12-hour lifetime (`supabase/functions/_shared/fcm.ts`). They are delivered without it too.

## Checking a build locally

Serve `dist-web/` with any static server that falls back to `index.html` (for example `npx serve -s dist-web`),
open it in Chrome, and use the device toolbar for a phone-size view.
