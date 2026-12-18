import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { T } from '@/components/ui';
import { URGENCY_COLORS, usePalette } from '@/constants/theme';
import { formatTime } from '@/lib/dates';
import { CalEvent, URGENCY_LABELS } from '@/lib/types';

export function EventRow({ event, color, groupName }: { event: CalEvent; color: string; groupName: string }) {
  const c = usePalette();
  const time = event.all_day
    ? 'All day'
    : `${formatTime(event.starts_at)}${event.ends_at ? `–${formatTime(event.ends_at)}` : ''}`;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/event', params: { id: event.id } })}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.7 : 1 },
      ]}>
      <View style={[styles.bar, { backgroundColor: color }]} />
      <View style={{ flex: 1, gap: 2 }}>
        <T bold>{event.title}</T>
        <T muted size={13}>
          {time} · {groupName}
        </T>
      </View>
      {event.urgency >= 2 ? (
        <View style={[styles.badge, { backgroundColor: URGENCY_COLORS[event.urgency] }]}>
          <T size={12} bold style={{ color: '#fff' }}>
            {URGENCY_LABELS[event.urgency]}
          </T>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  bar: { width: 6, alignSelf: 'stretch', borderRadius: 3 },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
});
