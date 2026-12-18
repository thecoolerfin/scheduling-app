import { useState } from 'react';

import { Button, Card, ErrorText, Field, Screen, T } from '@/components/ui';
import { supabase } from '@/lib/supabase';

export default function SignIn() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    setInfo(null);
    const creds = { email: email.trim(), password };
    const { data, error } =
      mode === 'in'
        ? await supabase.auth.signInWithPassword(creds)
        : await supabase.auth.signUp({ ...creds, options: { data: { display_name: name.trim() } } });
    setBusy(false);
    if (error) return setError(error.message);
    if (mode === 'up' && !data.session) {
      setInfo('Check your email to confirm the account, then sign in.');
      setMode('in');
    }
  }

  return (
    <Screen>
      <T bold size={30} style={{ marginTop: 48 }}>
        Scheduling App
      </T>
      <T muted>One calendar for all your groups.</T>
      <Card>
        {mode === 'up' && (
          <Field label="Your name" value={name} onChangeText={setName} placeholder="Finn" />
        )}
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          placeholder="you@example.com"
        />
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
          placeholder="At least 6 characters"
          onSubmitEditing={submit}
        />
        <ErrorText error={error} />
        {info ? <T>{info}</T> : null}
        <Button
          title={mode === 'in' ? 'Sign in' : 'Create account'}
          onPress={submit}
          loading={busy}
          disabled={!email || password.length < 6 || (mode === 'up' && !name.trim())}
        />
        <Button
          kind="secondary"
          title={mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}
          onPress={() => setMode(mode === 'in' ? 'up' : 'in')}
        />
      </Card>
    </Screen>
  );
}
