import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';

import { Screen, T } from '@/components/ui';
import { AuthProvider, useAuth } from '@/lib/auth';
import { DataProvider } from '@/lib/data';
import { isConfigured } from '@/lib/supabase';

function RootStack() {
  const { session, loading } = useAuth();
  if (loading) return null;
  const signedIn = Boolean(session);
  return (
    <Stack>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="group" options={{ title: 'Group' }} />
        <Stack.Screen name="event" options={{ title: 'Event', presentation: 'modal' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Screen name="join" options={{ title: 'Join group' }} />
    </Stack>
  );
}

export default function RootLayout() {
  const scheme = useColorScheme();
  if (!isConfigured) {
    return (
      <Screen>
        <T bold size={22}>
          Setup needed
        </T>
        <T>
          Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in a .env file, then restart.
          See SETUP.md.
        </T>
      </Screen>
    );
  }
  return (
    <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AuthProvider>
        <DataProvider>
          <RootStack />
        </DataProvider>
      </AuthProvider>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}
