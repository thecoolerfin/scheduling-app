import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform } from 'react-native';

import { DateTimeField } from '@/components/DateTimeField';
import { Button, Card, Chip, ErrorText, Field, Row, Screen, Swatches, T, ToggleRow } from '@/components/ui';
import { URGENCY_COLORS } from '@/constants/theme';
import { addToClockApp } from '@/lib/alarms';
import { notifyEvent, useData } from '@/lib/data';
import { supabase } from '@/lib/supabase';
import { CalEvent, GROUP_COLORS, Urgency, URGENCY_LABELS } from '@/lib/types';

function defaultStart(date?: string) {
  const d = new Date();
  if (date) {
    const [y, m, day] = date.split('-').map(Number);
    d.setFullYear(y, m - 1, day);
  }
  d.setHours(date ? 18 : d.getHours() + 1, 0, 0, 0);
  return d;
}

export default function EventScreen() {
  const params = useLocalSearchParams<{ id?: string; date?: string }>();
  const { events, loading } = useData();
  const existing = events.find((e) => e.id === params.id);

  // Wait for data, so the form starts with the saved values on a direct page load.
  if (loading) {
    return (
      <Screen>
        <T muted>Loading…</T>
      </Screen>
    );
  }
  if (params.id && !existing) {
    return (
      <Screen>
        <T>Event not found. It may have been deleted.</T>
      </Screen>
    );
  }
  return <EventForm key={params.id ?? 'new'} existing={existing} date={params.date} />;
}

function EventForm({ existing, date }: { existing?: CalEvent; date?: string }) {
  const { groups, groupById, refresh } = useData();

  const [title, setTitle] = useState(existing?.title ?? '');
  const [groupId, setGroupId] = useState(existing?.group_id ?? groups[0]?.id ?? '');
  const [start, setStart] = useState(() => (existing ? new Date(existing.starts_at) : defaultStart(date)));
  const [hasEnd, setHasEnd] = useState(Boolean(existing?.ends_at) || !existing);
  const [end, setEnd] = useState(() =>
    existing?.ends_at ? new Date(existing.ends_at) : new Date(start.getTime() + 60 * 60_000),
  );
  const [allDay, setAllDay] = useState(existing?.all_day ?? false);
  const [urgency, setUrgency] = useState<Urgency>(existing?.urgency ?? 1);
  const [color, setColor] = useState<string | null>(existing?.color ?? null);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openedAt] = useState(() => Date.now());

  function setStartKeepingLength(d: Date) {
    const length = end.getTime() - start.getTime();
    setStart(d);
    setEnd(new Date(d.getTime() + Math.max(length, 0)));
  }

  async function save() {
    setBusy(true);
    setError(null);
    const s = new Date(start);
    let e: Date | null = hasEnd ? new Date(end) : null;
    if (allDay) {
      s.setHours(0, 0, 0, 0);
      e = null;
    }
    if (e && e < s) {
      setBusy(false);
      return setError('The end must be after the start.');
    }
    const row = {
      title: title.trim(),
      group_id: groupId,
      starts_at: s.toISOString(),
      ends_at: e ? e.toISOString() : null,
      all_day: allDay,
      urgency,
      color,
      notes: notes.trim() || null,
    };
    const res = existing
      ? await supabase.from('events').update(row).eq('id', existing.id).select('id').single()
      : await supabase.from('events').insert(row).select('id').single();
    setBusy(false);
    if (res.error) return setError(res.error.message);
    if (urgency >= 2) notifyEvent(res.data.id);
    await refresh();
    router.back();
  }

  async function remove() {
    if (!existing) return;
    const ok =
      Platform.OS === 'web'
        ? window.confirm(`Delete "${existing.title}" for everyone in the group?`)
        : await new Promise<boolean>((r) =>
            Alert.alert('Delete event?', `"${existing.title}" goes for everyone in the group.`, [
              { text: 'Cancel', style: 'cancel', onPress: () => r(false) },
              { text: 'Delete', style: 'destructive', onPress: () => r(true) },
            ]),
          );
    if (!ok) return;
    const { error } = await supabase.from('events').delete().eq('id', existing.id);
    if (error) return setError(error.message);
    await refresh();
    router.back();
  }

  const groupColor = groupById[groupId]?.color;
  const startsSoon = start.getTime() - openedAt < 24 * 3600_000 && start.getTime() > openedAt;

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? 'Edit event' : 'New event' }} />
      <Card>
        <Field label="Title" value={title} onChangeText={setTitle} placeholder="Leg day" autoFocus={!existing} />
        <T muted size={13}>
          Group
        </T>
        <Row style={{ flexWrap: 'wrap' }}>
          {groups.map((g) => (
            <Chip key={g.id} label={g.name} color={g.color} selected={g.id === groupId} onPress={() => setGroupId(g.id)} />
          ))}
        </Row>
      </Card>

      <Card>
        <ToggleRow label="All day" value={allDay} onChange={setAllDay} />
        <DateTimeField label="Date" mode="date" value={start} onChange={setStartKeepingLength} />
        {!allDay ? (
          <>
            <Row style={{ alignItems: 'flex-end' }}>
              <DateTimeField label="Starts" mode="time" value={start} onChange={setStartKeepingLength} />
              {hasEnd ? <DateTimeField label="Ends" mode="time" value={end} onChange={setEnd} /> : null}
            </Row>
            <ToggleRow label="Has an end time" value={hasEnd} onChange={setHasEnd} />
          </>
        ) : null}
      </Card>

      <Card>
        <T muted size={13}>
          Urgency
        </T>
        <Row style={{ flexWrap: 'wrap' }}>
          {URGENCY_LABELS.map((label, i) => (
            <Chip
              key={label}
              label={label}
              color={URGENCY_COLORS[i]}
              selected={urgency === i}
              onPress={() => setUrgency(i as Urgency)}
            />
          ))}
        </Row>
        <T muted size={13}>
          Friends get an alarm only if this meets the level they chose in their alert settings.
          {allDay ? ' All-day events never ring.' : ''}
        </T>
      </Card>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T muted size={13}>
            Colour
          </T>
          <Chip label="Use group colour" color={groupColor} selected={color === null} onPress={() => setColor(null)} />
        </Row>
        <Swatches colors={GROUP_COLORS} value={color} onChange={setColor} />
        <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Optional" />
      </Card>

      <ErrorText error={error} />
      <Button title="Save" onPress={save} loading={busy} disabled={!title.trim() || !groupId} />
      {Platform.OS === 'android' && existing && startsSoon && !allDay ? (
        <Button
          kind="secondary"
          title="Also add to Clock app"
          onPress={() => addToClockApp(existing.title, start).catch((x) => setError(String(x)))}
        />
      ) : null}
      {existing ? <Button kind="danger" title="Delete event" onPress={remove} /> : null}
    </Screen>
  );
}
