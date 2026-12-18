# Scheduling App

A free shared calendar for a small group of friends. Everyone can be in several groups (gym, house, course). One merged, colour-coded calendar. Events have an urgency level, and each person chooses which ones ring as alarms.

- **Android:** APK with exact alarms.
- **iPhone:** web app on the Home Screen, with push notifications. Optional Clock alarms through Apple Shortcuts (experimental).

Built with Expo (React Native, TypeScript) and Supabase (free tier).

- Setup: [SETUP.md](SETUP.md)
- Spec: [docs/SPEC.md](docs/SPEC.md)
- iPhone alarms: [docs/iphone-shortcut.md](docs/iphone-shortcut.md)

## Layout

```
src/app/            screens (Expo Router)
src/components/     shared UI
src/lib/            Supabase client, data, alarms (alarms.ts Android, alarms.web.ts web push)
public/             PWA manifest, service worker, icons
supabase/migrations database schema, security rules, alarm rules
supabase/functions  alarms-feed (Shortcuts), notify-event and send-reminders (web push)
```

## Commands

```bash
npm run web         # run in the browser
npm run android     # run on an Android dev build
npm run typecheck
npm run lint
npm run build:web   # static site in dist/
npm run build:apk   # Android APK through EAS (free)
```
