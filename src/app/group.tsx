import * as Clipboard from 'expo-clipboard';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Platform, Share } from 'react-native';

import { Button, Card, ErrorText, Field, Row, Screen, Swatches, T, ToggleRow } from '@/components/ui';
import { useUserId } from '@/lib/auth';
import { useData } from '@/lib/data';
import { inviteLink } from '@/lib/invite';
import { supabase } from '@/lib/supabase';
import { GROUP_COLORS, Member } from '@/lib/types';

function confirm(message: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(message));
  return new Promise((resolve) =>
    Alert.alert('Are you sure?', message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Yes', style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = useUserId();
  const { groupById, refresh } = useData();
  const group = groupById[id];
  const [members, setMembers] = useState<Member[]>([]);
  const [nameDraft, setName] = useState<string | null>(null);
  const name = nameDraft ?? group?.name ?? '';
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const isOwner = group?.role === 'owner';

  const [membersVersion, setMembersVersion] = useState(0);
  const loadMembers = () => setMembersVersion((v) => v + 1);

  useEffect(() => {
    let live = true;
    supabase
      .from('group_members')
      .select('group_id, user_id, role, alerts_enabled, profiles(display_name)')
      .eq('group_id', id)
      .then(({ data, error }) => {
        if (!live) return;
        if (error) setError(error.message);
        setMembers((data ?? []) as unknown as Member[]);
      });
    return () => {
      live = false;
    };
  }, [id, membersVersion]);

  if (!group) {
    return (
      <Screen>
        <T>Group not found.</T>
      </Screen>
    );
  }

  const link = inviteLink(group.invite_code);

  async function run(p: PromiseLike<{ error: { message: string } | null }>) {
    setError(null);
    const { error } = await p;
    if (error) setError(error.message);
    await refresh();
    return !error;
  }

  async function copy() {
    await Clipboard.setStringAsync(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function share() {
    const message = `Join "${group.name}" on Scheduling App: ${link} (code ${group.invite_code})`;
    if (Platform.OS === 'web') {
      const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> };
      if (nav.share) return nav.share({ text: message }).catch(() => {});
      return copy();
    }
    await Share.share({ message });
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: group.name }} />
      <ErrorText error={error} />

      <Card>
        <T bold size={18}>
          Invite friends
        </T>
        <T muted>Send this link, or the code, to anyone who should join.</T>
        <T bold size={28} style={{ letterSpacing: 4 }}>
          {group.invite_code}
        </T>
        <T muted size={13}>
          {link}
        </T>
        <Row>
          <Button title="Share" onPress={share} style={{ flex: 1 }} />
          <Button kind="secondary" title={copied ? 'Copied' : 'Copy link'} onPress={copy} style={{ flex: 1 }} />
        </Row>
        {isOwner ? (
          <Button
            kind="secondary"
            title="Reset code (old links stop working)"
            onPress={() => run(supabase.rpc('reset_invite_code', { p_group: group.id }))}
          />
        ) : null}
      </Card>

      <Card>
        <ToggleRow
          label="Alarms for this group"
          hint="Turn off to never get alarms for this group's events."
          value={group.alerts_enabled}
          onChange={(v) =>
            run(
              supabase
                .from('group_members')
                .update({ alerts_enabled: v })
                .eq('group_id', group.id)
                .eq('user_id', userId!),
            )
          }
        />
      </Card>

      <Card>
        <T bold size={18}>
          Members ({members.length})
        </T>
        {members.map((m) => (
          <Row key={m.user_id} style={{ justifyContent: 'space-between' }}>
            <T>
              {m.profiles?.display_name ?? 'Unknown'}
              {m.user_id === userId ? ' (you)' : ''}
            </T>
            <Row>
              <T muted size={13}>
                {m.role === 'owner' ? 'Owner' : ''}
              </T>
              {isOwner && m.user_id !== userId ? (
                <Button
                  kind="secondary"
                  title="Remove"
                  onPress={async () => {
                    if (!(await confirm(`Remove ${m.profiles?.display_name ?? 'this member'}?`))) return;
                    await run(
                      supabase.from('group_members').delete().eq('group_id', group.id).eq('user_id', m.user_id),
                    );
                    loadMembers();
                  }}
                />
              ) : null}
            </Row>
          </Row>
        ))}
      </Card>

      {isOwner ? (
        <Card>
          <T bold size={18}>
            Edit group
          </T>
          <Field label="Name" value={name} onChangeText={setName} />
          <Swatches
            colors={GROUP_COLORS}
            value={group.color}
            onChange={(color) => run(supabase.from('groups').update({ color }).eq('id', group.id))}
          />
          <Button
            title="Save name"
            disabled={!name.trim() || name === group.name}
            onPress={() => run(supabase.from('groups').update({ name: name.trim() }).eq('id', group.id))}
          />
        </Card>
      ) : null}

      <Button
        kind="danger"
        title={isOwner ? 'Delete group and its events' : 'Leave group'}
        onPress={async () => {
          const ok = await confirm(
            isOwner ? `Delete "${group.name}" and all its events for everyone?` : `Leave "${group.name}"?`,
          );
          if (!ok) return;
          const done = await run(
            isOwner
              ? supabase.from('groups').delete().eq('id', group.id)
              : supabase.from('group_members').delete().eq('group_id', group.id).eq('user_id', userId!),
          );
          if (done) router.back();
        }}
      />
    </Screen>
  );
}
