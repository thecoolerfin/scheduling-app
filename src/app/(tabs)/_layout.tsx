import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import { ColorValue, Text } from 'react-native';

import { usePalette } from '@/constants/theme';
import { PENDING_INVITE_KEY } from '@/lib/invite';

const icon = (glyph: string) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <Text style={{ color, fontSize: 20 }}>{glyph}</Text>;
  };

export default function TabsLayout() {
  const c = usePalette();

  // Finish an invite link that was opened before signing in.
  useEffect(() => {
    AsyncStorage.getItem(PENDING_INVITE_KEY).then((code) => {
      if (code) router.push({ pathname: '/join', params: { code } });
    });
  }, []);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.primary,
        tabBarStyle: { backgroundColor: c.card, borderTopColor: c.border },
        headerStyle: { backgroundColor: c.card },
        headerTintColor: c.text,
      }}>
      <Tabs.Screen name="index" options={{ title: 'Calendar', tabBarIcon: icon('▦') }} />
      <Tabs.Screen name="groups" options={{ title: 'Groups', tabBarIcon: icon('◉') }} />
      <Tabs.Screen name="settings" options={{ title: 'Alerts', tabBarIcon: icon('⏰') }} />
    </Tabs>
  );
}
