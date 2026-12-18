# iPhone Clock alarms with Shortcuts (experimental)

Status: untested on a real iPhone. Web push works without this. This adds real Clock alarms that ring through silent mode.

## How it works

The app gives each user a private link (Alerts tab > iPhone Clock alarms > Copy link). The link returns the user's alarms for the next 24 hours, after their urgency threshold, muted groups, quiet hours and lead time. A Shortcut reads the link and makes one Clock alarm per entry. Automations run the Shortcut a few times a day.

Treat the link like a password. Tap **New link** in the app if it leaks.

## What the link returns

```json
{
  "count": 1,
  "alarms": [
    {
      "label": "Leg day (Gym) #3f2a9c1b",
      "time": "17:45",
      "hour": 17,
      "minute": 45,
      "date": "2026-12-18",
      "urgency": "High"
    }
  ]
}
```

Add `&format=text` for one line per alarm, like `17:45|Leg day (Gym) #3f2a9c1b`.

## Build the Shortcut

In the Shortcuts app, tap **+** and add these actions in order:

1. **Text**: paste your private link.
2. **Get Contents of URL**: input is the Text.
3. **Get Dictionary Value**: get the value for key `alarms`.
4. **Repeat with Each** item in the Dictionary Value. Inside the repeat:
   1. **Get Dictionary Value**: key `label` from **Repeat Item**. Rename the result to `Label` if offered.
   2. **Get Dictionary Value**: key `time` from **Repeat Item**.
   3. **Date**: set it to the `time` value. Shortcuts reads "17:45" as today at 17:45.
   4. **Find Alarms** where **Label** is the `label` value.
   5. **If** Alarms **does not have any value**:
      - **Create Alarm** at the Date, with the `label` value as its label.
   6. **End If**.
5. **End Repeat**.

Name it "Schedule alarms" and run it once by hand. iOS asks for permission to reach the link and to change alarms. Allow both.

The `#` code at the end of each label stops the Shortcut making the same alarm twice.

## Run it automatically

1. In Shortcuts, open **Automation > + > Time of Day**.
2. Pick a time, such as 07:00. Set it to repeat daily.
3. Choose **Run Immediately** (not "Run After Confirmation") and turn off **Notify When Run**.
4. Pick the "Schedule alarms" shortcut.
5. Repeat for 12:00, 17:00 and 21:00, or whatever suits.

An urgent event added between runs gets its alarm at the next run. The web push notification still arrives at once.

## Tidy up old alarms (optional)

Add a second Shortcut: **Find Alarms** where **Label contains** `#`, then **Delete Alarms**. Run it once a week, or add it to the start of "Schedule alarms".

## Things to test first

- Does **Create Alarm** run without asking for confirmation from an automation?
- Does an alarm for 01:00 made at 21:00 ring tomorrow at 01:00, not today?
- Does **Find Alarms** match labels exactly?

Please report what works so this guide can be fixed.
