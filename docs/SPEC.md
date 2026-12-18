# Scheduling App: spec (version 1)

A shared calendar for about 10 friends. Each friend can be in many groups, such as Gym, House and Course. Alarms ring only when a friend asks for them.

## Platforms

| Who | Gets | Alerts |
| --- | --- | --- |
| Android users | An APK built free with EAS Build | Exact alarms on the alarm sound channel, even with the app closed |
| iPhone users | The web app, added to the Home Screen | Web push notifications (iOS 16.4 or later) |
| iPhone users who want real alarms | The web app plus an Apple Shortcut | Clock alarms made by the Shortcut. Untested. |

No paid accounts. No Mac. Backend is the Supabase free tier.

## Must-haves in this version

1. Sign in with email and password.
2. Create a group, with a name and colour. Invite friends with a link or an 8-character code. The owner can reset the code.
3. Each user in any number of groups.
4. One merged month calendar. Each event shows its group colour, or its own colour. Group filter chips hide or show groups.
5. Add, edit and delete events: title, group, date, start and end time or all day, urgency (low, normal, high, critical), colour, notes. Any group member can edit.
6. Alert settings per user:
   - Master switch, off by default.
   - Urgency threshold: ring for events at this level or above. Default high.
   - Lead time: ring 0 to 120 minutes before the start. Default 15.
   - Per-group switch, on by default once the master switch is on.
   - Quiet hours, with an option to let critical events ring anyway.
7. Alerts:
   - Android: the app schedules the next 7 days of alarms. A background task re-syncs about every 15 minutes. An "Also add to Clock app" button sets a real Clock alarm for events in the next 24 hours.
   - Web: a push when someone adds or changes an event at or above the user's threshold, and a push at alarm time (cron job every 5 minutes).
   - Shortcuts feed: a private link returning the user's alarms for the next 24 hours as JSON or text.

All three alert routes use one database function, `alerts_for_user`, so the rules match everywhere.

## Not in this version

Recurring events, RSVP, comments, free/busy view, calendar feed export, widgets. These are the "should have" and "could have" items from the research doc.

## Data model

- `profiles`: display name per user.
- `groups`: name, colour, invite code, creator.
- `group_members`: user, group, role (owner or member), per-group alert switch.
- `events`: group, title, notes, start, end, all day, urgency 0 to 3, colour.
- `alert_settings`: master switch, threshold, lead minutes, quiet hours, time zone, Shortcuts feed token.
- `push_subscriptions`: web push endpoints per browser.
- `reminders_sent`: stops duplicate reminder pushes.

Row level security: users see only groups they belong to, the events of those groups, and the names of people who share a group with them.

## Known limits

- Android alarm sound is a 30 second tone on the alarm stream. It does not loop until dismissed. A looping full-screen alarm needs a custom native module.
- Some Android makers (Xiaomi, Huawei, Samsung battery savers) delay background tasks. Opening the app re-syncs at once.
- Web push on iPhone is a normal notification. Silent mode and Focus mute it.
- Clock alarms made by a Shortcut have no date, so the feed only returns the next 24 hours.
- Multi-day events show on their start day only.
