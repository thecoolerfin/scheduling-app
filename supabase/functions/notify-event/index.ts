// Called by the app after it creates or changes an event.
// POST { "event_id": "..." } with the user's login token.
// Pushes a notification to other members whose settings ask for this event.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { admin, json, URGENCY } from '../_shared/admin.ts';
import { pushToUser } from '../_shared/push.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return json({});
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  // Act as the caller, so row level security proves they are in the group.
  const caller = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
  const { data: userData } = await caller.auth.getUser();
  if (!userData.user) return json({ error: 'Not signed in' }, 401);

  const { event_id } = await req.json().catch(() => ({}));
  if (typeof event_id !== 'string') return json({ error: 'event_id required' }, 400);

  const { data: event, error } = await caller
    .from('events')
    .select('id, title, starts_at, urgency, groups(name)')
    .eq('id', event_id)
    .maybeSingle();
  if (error) return json({ error: error.message }, 500);
  if (!event) return json({ error: 'Event not found' }, 404);

  const { data: targets, error: tErr } = await admin.rpc('event_push_targets', {
    p_event: event_id,
    p_exclude: userData.user.id,
  });
  if (tErr) return json({ error: tErr.message }, 500);

  const groupName = (event.groups as unknown as { name: string } | null)?.name ?? 'Group';
  const when = new Date(event.starts_at).toUTCString().slice(0, 22);
  let sent = 0;
  for (const t of targets ?? []) {
    sent += await pushToUser(t.user_id, {
      title: `${URGENCY[event.urgency]}: ${event.title}`,
      body: `${groupName} · ${when} UTC`,
      url: `/event?id=${event.id}`,
      tag: `event-${event.id}`,
      urgent: event.urgency >= 2,
    });
  }
  return json({ targets: targets?.length ?? 0, sent });
});
