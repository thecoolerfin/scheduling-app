import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { DateTimeField } from '@/components/DateTimeField';
import { Button, Card, Chip, ErrorText, Field, Row, Screen, T, ToggleRow } from '@/components/ui';
import { URGENCY_COLORS } from '@/constants/theme';
import {
  AlarmPermissionState,
  disableWebPush,
  enableWebPush,
  getAlarmPermissions,
  getWebPushStatus,
  setUpAlarms,
  syncAlarms,
  WebPushStatus,
} from '@/lib/alarms';
import { useUserId } from '@/lib/auth';
import { deviceTimeZone, pad, trimTime } from '@/lib/dates';
import { useData } from '@/lib/data';
import { FUNCTIONS_URL, supabase } from '@/lib/supabase';
import { AlertSettings, Urgency, URGENCY_LABELS } from '@/lib/types';

const LEADS = [0, 5, 10, 15, 30, 60, 120];

function timeToDate(t: string | null, fallback: string) {
  const [h, m] = (t ?? fallback).split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}
const dateToTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

const PUSH_TEXT: Record<WebPushStatus, string> = {
  unsupported: 'This browser cannot receive push notifications.',
  'needs-install': 'On iPhone: tap Share, then "Add to Home Screen", then open the app from the Home Screen.',
  off: 'Off on this device.',
  on: 'On for this device.',
  blocked: 'Blocked. Allow notifications for this site in browser settings.',
};

export default function SettingsScreen() {
  const userId = useUserId();
  const { settings, refresh, groups } = useData();
  // Local edits shown at once, on top of the saved settings.
  const [draft, setDraft] = useState<Partial<AlertSettings>>({});
  const s: AlertSettings | null = settings ? { ...settings, ...draft } : null;
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [perm, setPerm] = useState<AlarmPermissionState | null>(null);
  const [pushStatus, setPushStatus] = useState<WebPushStatus>('unsupported');
  const [scheduled, setScheduled] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!userId) return;
    supabase
      .from('profiles')
      .select('display_name')
      .eq('id', userId)
      .single()
      .then(({ data }) => setName(data?.display_name ?? ''));
    if (Platform.OS === 'android') getAlarmPermissions().then(setPerm);
    if (Platform.OS === 'web') getWebPushStatus().then(setPushStatus);
  }, [userId]);

  async function patch(change: Partial<AlertSettings>) {
    if (!s) return;
    const timezone = deviceTimeZone();
    setDraft((d) => ({ ...d, ...change, timezone }));
    setError(null);
    const { error } = await supabase
      .from('alert_settings')
      .update({ ...change, timezone })
      .eq('user_id', s.user_id);
    if (error) setError(error.message);
    await refresh();
    if (Platform.OS === 'android') setScheduled(await syncAlarms().catch(() => null));
  }

  if (!s) {
    return (
      <Screen>
        <T muted>Loading…</T>
      </Screen>
    );
  }

  const feedUrl = `${FUNCTIONS_URL}/alarms-feed?token=${s.feed_token}`;
  const quietOn = Boolean(s.quiet_start && s.quiet_end);
  const mutedGroups = groups.filter((g) => !g.alerts_enabled).map((g) => g.name);

  return (
    <Screen>
      <ErrorText error={error} />

      <Card>
        <ToggleRow
          label="Alarms on"
          hint="Off by default. Nothing rings unless this is on."
          value={s.alerts_enabled}
          onChange={async (v) => {
            await patch({ alerts_enabled: v });
            if (v && Platform.OS === 'android') setPerm(await setUpAlarms());
          }}
        />
      </Card>

      <Card>
        <T bold>Ring for events that are at least</T>
        <Row style={{ flexWrap: 'wrap' }}>
          {URGENCY_LABELS.map((label, i) => (
            <Chip
              key={label}
              label={label}
              color={URGENCY_COLORS[i]}
              selected={s.urgency_threshold === i}
              onPress={() => patch({ urgency_threshold: i as Urgency })}
            />
          ))}
        </Row>
        <T bold>Ring this long before the start</T>
        <Row style={{ flexWrap: 'wrap' }}>
          {LEADS.map((m) => (
            <Chip
              key={m}
              label={m === 0 ? 'At start' : m < 60 ? `${m} min` : `${m / 60} h`}
              selected={s.lead_minutes === m}
              onPress={() => patch({ lead_minutes: m })}
            />
          ))}
        </Row>
        <T muted size={13}>
          {mutedGroups.length
            ? `Muted groups: ${mutedGroups.join(', ')}. Change this on each group's page.`
            : "Every group can ring. Mute a group on that group's page."}
        </T>
      </Card>

      <Card>
        <ToggleRow
          label="Quiet hours"
          hint="No alarms in this window."
          value={quietOn}
          onChange={(v) => patch(v ? { quiet_start: '23:00', quiet_end: '07:00' } : { quiet_start: null, quiet_end: null })}
        />
        {quietOn ? (
          <>
            <Row style={{ alignItems: 'flex-end' }}>
              <DateTimeField
                label="From"
                mode="time"
                value={timeToDate(s.quiet_start, '23:00')}
                onChange={(d) => patch({ quiet_start: dateToTime(d) })}
              />
              <DateTimeField
                label="To"
                mode="time"
                value={timeToDate(s.quiet_end, '07:00')}
                onChange={(d) => patch({ quiet_end: dateToTime(d) })}
              />
            </Row>
            <T muted size={13}>
              {trimTime(s.quiet_start)} to {trimTime(s.quiet_end)}, {s.timezone}
            </T>
            <ToggleRow
              label="Critical events ring anyway"
              value={s.critical_overrides_quiet}
              onChange={(v) => patch({ critical_overrides_quiet: v })}
            />
          </>
        ) : null}
      </Card>

      {Platform.OS === 'android' ? (
        <Card>
          <T bold>This phone</T>
          <T muted size={13}>
            Notifications: {perm?.notifications ? 'allowed' : 'not allowed'}. Exact alarms:{' '}
            {perm?.exactAlarms ? 'allowed' : 'not allowed'}.
            {scheduled !== null ? ` ${scheduled} alarm(s) set for the next 7 days.` : ''}
          </T>
          <Button
            kind="secondary"
            title="Set up alarms on this phone"
            onPress={async () => {
              setPerm(await setUpAlarms());
              setScheduled(await syncAlarms().catch(() => null));
            }}
          />
        </Card>
      ) : null}

      {Platform.OS === 'web' ? (
        <Card>
          <T bold>Notifications on this device</T>
          <T muted size={13}>
            {PUSH_TEXT[pushStatus]}
          </T>
          {pushStatus === 'off' ? (
            <Button
              title="Turn on notifications"
              onPress={() =>
                enableWebPush()
                  .then(() => getWebPushStatus().then(setPushStatus))
                  .catch((e) => setError(String(e.message ?? e)))
              }
            />
          ) : null}
          {pushStatus === 'on' ? (
            <Button
              kind="secondary"
              title="Turn off on this device"
              onPress={() => disableWebPush().then(() => getWebPushStatus().then(setPushStatus))}
            />
          ) : null}
        </Card>
      ) : null}

      {Platform.OS !== 'android' ? (
        <Card>
          <T bold>iPhone Clock alarms (experimental)</T>
          <T muted size={13}>
            A Shortcut can read this private link and set real Clock alarms. Keep the link secret. See
            docs/iphone-shortcut.md in the project for the steps.
          </T>
          <T size={12} muted>
            {feedUrl}
          </T>
          <Row>
            <Button
              kind="secondary"
              title={copied ? 'Copied' : 'Copy link'}
              style={{ flex: 1 }}
              onPress={async () => {
                await Clipboard.setStringAsync(feedUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            />
            <Button
              kind="secondary"
              title="New link"
              style={{ flex: 1 }}
              onPress={async () => {
                const { error } = await supabase.rpc('reset_feed_token');
                if (error) setError(error.message);
                await refresh();
              }}
            />
          </Row>
        </Card>
      ) : null}

      <Card>
        <Field label="Your name" value={name} onChangeText={setName} />
        <Button
          kind="secondary"
          title="Save name"
          disabled={!name.trim()}
          onPress={async () => {
            const { error } = await supabase
              .from('profiles')
              .update({ display_name: name.trim() })
              .eq('id', userId!);
            if (error) setError(error.message);
          }}
        />
      </Card>

      <Button kind="danger" title="Sign out" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );
}
