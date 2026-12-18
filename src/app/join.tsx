import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button, Card, ErrorText, Field, Screen, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useData } from '@/lib/data';
import { PENDING_INVITE_KEY } from '@/lib/invite';
import { supabase } from '@/lib/supabase';

export default function Join() {
  const params = useLocalSearchParams<{ code?: string }>();
  const { session, loading } = useAuth();
  const { refresh } = useData();
  const [code, setCode] = useState((params.code ?? '').toUpperCase());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Not signed in: remember the code and sign in first.
  useEffect(() => {
    if (loading || session) return;
    if (params.code) AsyncStorage.setItem(PENDING_INVITE_KEY, params.code);
    router.replace('/sign-in');
  }, [loading, session, params.code]);

  async function join() {
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc('join_group', { p_code: code });
    setBusy(false);
    if (error) return setError(error.message);
    await AsyncStorage.removeItem(PENDING_INVITE_KEY);
    await refresh();
    router.replace({ pathname: '/group', params: { id: data as string } });
  }

  if (!session) return null;
  return (
    <Screen>
      <Card>
        <T bold size={20}>
          Join a group
        </T>
        <T muted>Enter the 8-character invite code a friend sent.</T>
        <Field
          label="Invite code"
          value={code}
          onChangeText={(t) => setCode(t.toUpperCase())}
          autoCapitalize="characters"
          placeholder="AB12CD34"
        />
        <ErrorText error={error} />
        <Button title="Join" onPress={join} loading={busy} disabled={code.trim().length < 4} />
      </Card>
    </Screen>
  );
}
