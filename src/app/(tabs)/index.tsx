import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { EventRow } from '@/components/EventRow';
import { MonthGrid } from '@/components/MonthGrid';
import { Button, Card, Chip, ErrorText, Row, T } from '@/components/ui';
import { MaxContentWidth, usePalette } from '@/constants/theme';
import { addMonths, dayKey, formatDayHeading, formatMonth, startOfDay, startOfMonth } from '@/lib/dates';
import { eventColor, useData } from '@/lib/data';

export default function CalendarScreen() {
  const c = usePalette();
  const { groups, events, groupById, loading, error, refresh } = useData();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selected, setSelected] = useState(() => startOfDay(new Date()));
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [now] = useState(() => Date.now());

  const visible = useMemo(() => events.filter((e) => !hidden.has(e.group_id)), [events, hidden]);

  const dots = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const e of visible) {
      const k = dayKey(new Date(e.starts_at));
      (map[k] ??= []).push(eventColor(e, groupById));
    }
    return map;
  }, [visible, groupById]);

  const dayEvents = visible.filter((e) => dayKey(new Date(e.starts_at)) === dayKey(selected));

  const upcoming = visible.filter((e) => new Date(e.starts_at).getTime() >= now).slice(0, 8);

  function toggle(id: string) {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setHidden(next);
  }

  function selectDay(d: Date) {
    setSelected(d);
    if (d.getMonth() !== month.getMonth()) setMonth(startOfMonth(d));
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}>
        <View style={styles.inner}>
          <ErrorText error={error} />
          {groups.length === 0 && !loading ? (
            <Card>
              <T bold>Start with a group</T>
              <T muted>Create a group such as Gym or House, or join one with an invite code.</T>
              <Button title="Go to groups" onPress={() => router.push('/groups')} />
            </Card>
          ) : null}

          {groups.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {groups.map((g) => (
                <Chip
                  key={g.id}
                  label={g.name}
                  color={g.color}
                  selected={!hidden.has(g.id)}
                  onPress={() => toggle(g.id)}
                />
              ))}
            </ScrollView>
          ) : null}

          <Card>
            <Row style={{ justifyContent: 'space-between' }}>
              <Pressable onPress={() => setMonth(addMonths(month, -1))} hitSlop={12}>
                <T size={22}>‹</T>
              </Pressable>
              <Pressable
                onPress={() => {
                  setMonth(startOfMonth(new Date()));
                  setSelected(startOfDay(new Date()));
                }}>
                <T bold size={18}>
                  {formatMonth(month)}
                </T>
              </Pressable>
              <Pressable onPress={() => setMonth(addMonths(month, 1))} hitSlop={12}>
                <T size={22}>›</T>
              </Pressable>
            </Row>
            <MonthGrid month={month} selected={selected} onSelect={selectDay} dots={dots} />
          </Card>

          <Row style={{ justifyContent: 'space-between' }}>
            <T bold size={18}>
              {formatDayHeading(selected)}
            </T>
            {groups.length > 0 ? (
              <Button
                title="+ Event"
                onPress={() => router.push({ pathname: '/event', params: { date: dayKey(selected) } })}
              />
            ) : null}
          </Row>
          {dayEvents.length === 0 ? <T muted>Nothing planned.</T> : null}
          {dayEvents.map((e) => (
            <EventRow
              key={e.id}
              event={e}
              color={eventColor(e, groupById)}
              groupName={groupById[e.group_id]?.name ?? ''}
            />
          ))}

          {upcoming.length > 0 ? (
            <>
              <T bold size={18} style={{ marginTop: 8 }}>
                Coming up
              </T>
              {upcoming.map((e) => (
                <View key={e.id} style={{ gap: 4 }}>
                  <T muted size={12}>
                    {formatDayHeading(new Date(e.starts_at))}
                  </T>
                  <EventRow
                    event={e}
                    color={eventColor(e, groupById)}
                    groupName={groupById[e.group_id]?.name ?? ''}
                  />
                </View>
              ))}
            </>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1 },
  inner: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', padding: 16, gap: 12 },
});
