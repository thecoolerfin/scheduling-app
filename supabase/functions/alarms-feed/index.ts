// iPhone Shortcuts alarm feed. UNTESTED on a real iPhone.
//
// GET /functions/v1/alarms-feed?token=<feed_token>[&hours=24][&format=text]
//
// Returns the user's upcoming alarms, using the same rules as the app
// (master switch, urgency threshold, per-group opt-in, quiet hours, lead time).
// A Shortcut reads this with "Get Contents of URL" and makes one Clock alarm
// per entry. Times are in the user's own time zone from their settings.
import { admin, json, URGENCY } from '../_shared/admin.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return json({});
  const url = new URL(req.url);
  const token = url.searchParams.get('token') ?? '';
  const hours = Math.min(Math.max(Number(url.searchParams.get('hours') ?? 24) || 24, 1), 168);
  if (!UUID.test(token)) return json({ error: 'Missing or bad token' }, 400);

  const { data: settings, error } = await admin
    .from('alert_settings')
    .select('user_id')
    .eq('feed_token', token)
    .maybeSingle();
  if (error) return json({ error: error.message }, 500);
  if (!settings) return json({ error: 'Unknown token' }, 404);

  const now = new Date();
  const until = new Date(now.getTime() + hours * 3600_000);
  const { data, error: rpcError } = await admin.rpc('alerts_for_user', {
    p_user: settings.user_id,
    p_from: now.toISOString(),
    p_to: until.toISOString(),
  });
  if (rpcError) return json({ error: rpcError.message }, 500);

  type Row = {
    event_id: string; title: string; group_name: string; urgency: number;
    starts_at: string; alarm_at: string; alarm_local: string;
  };
  const alarms = ((data ?? []) as Row[]).map((a) => {
    // alarm_local looks like "2026-12-18T07:45:00" in the user's time zone.
    const [date, time] = a.alarm_local.split('T');
    const [hour, minute] = time.split(':').map(Number);
    return {
      id: a.event_id,
      // Label shown on the Clock alarm. The id suffix lets the Shortcut skip duplicates.
      label: `${a.title} (${a.group_name}) #${a.event_id.slice(0, 8)}`,
      title: a.title,
      group: a.group_name,
      urgency: URGENCY[a.urgency],
      date,
      hour,
      minute,
      time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      alarm_at: a.alarm_at,
      starts_at: a.starts_at,
    };
  });

  if (url.searchParams.get('format') === 'text') {
    // One alarm per line: "HH:MM|label". Easier to split in Shortcuts than JSON.
    return new Response(alarms.map((a) => `${a.time}|${a.label}`).join('\n'), {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  return json({ generated_at: now.toISOString(), count: alarms.length, alarms });
});
