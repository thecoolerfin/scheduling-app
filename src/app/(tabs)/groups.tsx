import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { Button, Card, Dot, ErrorText, Field, Row, Screen, Swatches, T } from '@/components/ui';
import { useData } from '@/lib/data';
import { supabase } from '@/lib/supabase';
import { GROUP_COLORS } from '@/lib/types';

export default function GroupsScreen() {
  const { groups, refresh } = useData();
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(GROUP_COLORS[groups.length % GROUP_COLORS.length]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    const { data, error } = await supabase
      .from('groups')
      .insert({ name: name.trim(), color })
      .select('id')
      .single();
    setBusy(false);
    if (error) return setError(error.message);
    setName('');
    await refresh();
    router.push({ pathname: '/group', params: { id: data.id } });
  }

  return (
    <Screen>
      {groups.map((g) => (
        <Pressable key={g.id} onPress={() => router.push({ pathname: '/group', params: { id: g.id } })}>
          <Card>
            <Row>
              <Dot color={g.color} size={14} />
              <T bold style={{ flex: 1 }}>
                {g.name}
              </T>
              <T muted size={13}>
                {g.role === 'owner' ? 'Owner' : 'Member'}
                {g.alerts_enabled ? '' : ' · alerts off'}
              </T>
            </Row>
          </Card>
        </Pressable>
      ))}

      <Card>
        <T bold size={18}>
          New group
        </T>
        <Field label="Name" value={name} onChangeText={setName} placeholder="Gym, House, Course…" />
        <T muted size={13}>
          Colour
        </T>
        <Swatches colors={GROUP_COLORS} value={color} onChange={setColor} />
        <ErrorText error={error} />
        <Button title="Create group" onPress={create} loading={busy} disabled={!name.trim()} />
      </Card>

      <Button kind="secondary" title="Join a group with a code" onPress={() => router.push('/join')} />
    </Screen>
  );
}
