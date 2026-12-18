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
2. Open **SQL Editor**. Paste all of `supabase/migrations/20261218000000_init.sql` and run it. Then paste `supabase/migrations/20261218010000_grants.sql` and run it. Without the second file, the app shows "permission denied for table groups".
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
EXPO_PUBLIC_WEB_URL=https://scheduling-app.pages.dev
```

`EXPO_PUBLIC_SUPABASE_URL` ends at `.co`. Do not add `/rest/v1/`. `EXPO_PUBLIC_WEB_URL` is the Cloudflare address from step 6, not the Supabase address. It only affects invite links, so a guess is fine until step 6 is done.

After any change to `.env`, stop the app (Ctrl+C) and start it again with `npx expo start --web -c`. The values are read only at start-up.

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

Cloudflare Pages hosts the web app for free and rebuilds it each time `main` changes. The app's settings are baked in when it builds, so the variables must be added **before** the first deploy.

### 6a. Create the project

1. Sign in at [dash.cloudflare.com](https://dash.cloudflare.com). Create a free account if needed. No domain is needed.
2. In the left menu, click **Workers & Pages** (under **Compute** in newer layouts).
3. Click **Create application**.
4. The page opens on Workers. At the bottom, click **Get started** next to "Looking to deploy Pages?". It may say **Continue to Pages** instead.
5. Click **Import an existing Git repository**, then **Get started**.
6. Click **Connect GitHub**. A GitHub page opens:
   - Choose your account.
   - Pick **Only select repositories**, select `scheduling-app`, and click **Install & Authorize**.
7. Back in Cloudflare, select `thecoolerfin/scheduling-app` and click **Begin setup**.

### 6b. Build settings

On **Set up builds and deployments**, fill in:

| Field | Value |
| --- | --- |
| Project name | `scheduling-app`. This becomes `scheduling-app.pages.dev`. If the name is taken, pick another one. |
| Production branch | `main` |
| Framework preset | `None` |
| Build command | `npx expo export -p web` |
| Build output directory | `dist` |
| Root directory (advanced) | leave empty |

Open **Environment variables (advanced)** and click **+ Add variable** for each row. Type each name exactly as shown:

| Variable name | Value |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | `https://YOUR-REF.supabase.co`, ending at `.co` with no `/rest/v1/` |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | the long `eyJ...` anon key |
| `EXPO_PUBLIC_VAPID_PUBLIC_KEY` | the public VAPID key from step 3 |
| `EXPO_PUBLIC_WEB_URL` | `https://scheduling-app.pages.dev`, using the project name you chose, with no slash at the end |
| `NODE_VERSION` | `22` |

Click **Save and Deploy**. The build log runs for 2 to 4 minutes. It should end with "Success: Your site was deployed!". Click **Continue to project**.

### 6c. Find the address and check it

1. The project page shows the address under **Production** or **Domains**, ending in `.pages.dev`.
2. Open it on your phone. You should see the Scheduling App sign-in screen.
3. If the address differs from what you typed for `EXPO_PUBLIC_WEB_URL`, fix it with step 6d.

### 6d. Change a variable later

1. Go to **Workers & Pages**, click the project, then **Settings**, then **Variables and Secrets**. Older layouts call it **Environment variables**.
2. Edit the value under **Production** and click **Save**.
3. Saving does not rebuild the site. Open the **Deployments** tab, click the **...** menu on the newest deployment, and click **Retry deployment**.

Every push to `main` rebuilds the site automatically.

### If Cloudflare made a Worker instead of a Pages project

Cloudflare now steers new Git projects to Workers. That works too. Cloudflare detects the Expo project by itself. The differences:

- Build command: `npx expo export -p web`. Deploy command: `npx wrangler deploy` (the default).
- The variables go under the Worker's **Settings**, then **Build**, then **Build variables and secrets**. The other variables section (runtime) is not read by the build.
- The address ends in `.workers.dev`, for example `https://scheduling-app.<your-subdomain>.workers.dev`. Use it for `EXPO_PUBLIC_WEB_URL`.
- To rebuild after changing a variable, open **Deployments** and redeploy, or push a commit.

### If it fails

- **The build log says `npx: command not found`, or the Node version is too old:** check that `NODE_VERSION` is `22`.
- **The site shows "Setup needed":** a Supabase variable is missing or misspelled. Fix it (step 6d) and retry the deployment.
- **The page is blank:** open it in a desktop browser, press F12, and copy the red error from the Console tab.

## 7. Build the Android APK

```bash
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value https://abcd1234.supabase.co --visibility plaintext
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value eyJ... --visibility plaintext
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_WEB_URL --value https://scheduling-app.pages.dev --visibility plaintext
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
