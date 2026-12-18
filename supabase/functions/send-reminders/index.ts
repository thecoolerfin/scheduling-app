// Runs every 5 minutes from pg_cron (see supabase/cron.sql).
// Pushes a web notification for each alarm now due, once per user and event.
import { admin, json, URGENCY } from '../_shared/admin.ts';
import { pushToUser } from '../_shared/push.ts';

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) {
    return json({ error: 'Forbidden' }, 403);
  }

  const now = Date.now();
  // Look back 15 minutes so a late or skipped run still catches up.
  const { data, error } = await admin.rpc('due_push_alerts', {
    p_from: new Date(now - 15 * 60_000).toISOString(),
    p_to: new Date(now + 60_000).toISOString(),
  });
  if (error) return json({ error: error.message }, 500);

  let sent = 0;
  for (const a of data ?? []) {
    const time = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit', minute: '2-digit', timeZone: a.timezone,
    }).format(new Date(a.starts_at));
    sent += await pushToUser(a.user_id, {
      title: `⏰ ${a.title}`,
      body: `${URGENCY[a.urgency]} · ${a.group_name} · starts ${time}`,
      url: `/event?id=${a.event_id}`,
      tag: `alarm-${a.event_id}`,
      urgent: true,
    });
    await admin.from('reminders_sent').insert({
      event_id: a.event_id, user_id: a.user_id, alarm_at: a.alarm_at,
    });
  }
  return json({ due: data?.length ?? 0, sent });
});
