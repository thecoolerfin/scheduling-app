# Setup guide

Everything here is free. Works from Windows. Takes about 45 minutes the first time.

You need: Node.js 20 or later, a GitHub account, and free accounts on [Supabase](https://supabase.com), [Expo](https://expo.dev) and [Cloudflare](https://dash.cloudflare.com) (for hosting the web app).

## 1. Install

```bash
git clone https://github.com/thecoolerfin/scheduling-app.git
cd scheduling-app
npm install
```

## 2. Create the Supabase project

1. In Supabase, create a new project. Pick the region closest to your friends.
2. Open **SQL Editor**, paste all of `supabase/migrations/20261218000000_init.sql`, and run it.
3. Open **Authentication > Sign In / Providers > Email**. Turn off **Confirm email**. The free email sender allows only a few emails an hour, and 10 friends will hit that limit.
4. Open **Project Settings > API**. Copy the **Project URL** and the **anon public** key.

## 3. Make the web push keys

```bash
npx web-push generate-vapid-keys
```

Keep both keys. The public key goes in the app. The private key goes only into Supabase.

## 4. Configure the app

Copy `.env.example` to `.env` and fill it in:

```
EXPO_PUBLIC_SUPABASE_URL=https://abcd1234.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJ...
EXPO_PUBLIC_VAPID_PUBLIC_KEY=BPx...
EXPO_PUBLIC_WEB_URL=https://crew-calendar.pages.dev
```

Leave `EXPO_PUBLIC_WEB_URL` as a guess for now and fix it after step 6.

Try it: `npm run web` opens the app in your browser.

## 5. Deploy the server functions

```bash
npx supabase login
npx supabase link --project-ref abcd1234
npx supabase secrets set VAPID_PUBLIC_KEY=BPx... VAPID_PRIVATE_KEY=xyz... VAPID_SUBJECT=mailto:you@example.com CRON_SECRET=pick-a-long-random-string
npx supabase functions deploy alarms-feed --no-verify-jwt
npx supabase functions deploy send-reminders --no-verify-jwt
npx supabase functions deploy notify-event
```

The project ref is the `abcd1234` part of your Supabase URL.

Then turn on reminder pushes: open `supabase/cron.sql`, replace `YOUR-PROJECT-REF` and `YOUR-CRON-SECRET`, and run it in the SQL Editor.

## 6. Host the web app (for iPhone friends)

Cloudflare Pages is free and works with private GitHub repos.

1. In Cloudflare, open **Workers & Pages > Create > Pages > Connect to Git**, and pick this repo.
2. Build command: `npx expo export -p web`. Output directory: `dist`.
3. Under **Environment variables**, add the four `EXPO_PUBLIC_...` values from your `.env`.
4. Deploy. Copy the `*.pages.dev` address into `EXPO_PUBLIC_WEB_URL` in both `.env` and Cloudflare, then redeploy.

Each push to the main branch redeploys the site.

## 7. Build the Android APK

```bash
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value https://abcd1234.supabase.co --visibility plaintext
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value eyJ... --visibility plaintext
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_WEB_URL --value https://crew-calendar.pages.dev --visibility plaintext
npm run build:apk
```

The free plan builds in the cloud, sometimes after a queue. When it ends, EAS prints a link. Send that link to Android friends. They open it, download the APK, and allow "install unknown apps" once.

## 8. What each friend does

**Android**

1. Install the APK and create an account.
2. Open **Alerts**, turn on **Alarms on**, and allow notifications and **Alarms & reminders** when asked.
3. Pick the urgency level and quiet hours.
4. Optional: in Android settings, set the app's battery use to **Unrestricted** so background syncs are not delayed.

**iPhone**

1. Open the web app link in Safari.
2. Tap **Share > Add to Home Screen**. Open the app from the Home Screen icon.
3. Create an account. Open **Alerts**, turn on **Alarms on**, and tap **Turn on notifications**.
4. Optional, for real Clock alarms: follow `docs/iphone-shortcut.md`.

## Checks before sharing

```bash
npm run typecheck
npm run lint
npm run build:web
```
