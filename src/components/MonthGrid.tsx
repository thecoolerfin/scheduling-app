import { Pressable, StyleSheet, Text, View } from 'react-native';

import { usePalette } from '@/constants/theme';
import { dayKey, monthGrid } from '@/lib/dates';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

type Props = {
  month: Date;
  selected: Date;
  onSelect: (d: Date) => void;
  /** dayKey -> colours of that day's events */
  dots: Record<string, string[]>;
};

export function MonthGrid({ month, selected, onSelect, dots }: Props) {
  const c = usePalette();
  const today = dayKey(new Date());
  const sel = dayKey(selected);
  const days = monthGrid(month);

  return (
    <View>
      <View style={styles.week}>
        {WEEKDAYS.map((w, i) => (
          <Text key={i} style={[styles.weekday, { color: c.textSecondary }]}>
            {w}
          </Text>
        ))}
      </View>
      {Array.from({ length: 6 }, (_, row) => (
        <View key={row} style={styles.week}>
          {days.slice(row * 7, row * 7 + 7).map((d) => {
            const key = dayKey(d);
            const inMonth = d.getMonth() === month.getMonth();
            const isSel = key === sel;
            const colors = dots[key] ?? [];
            return (
              <Pressable
                key={key}
                onPress={() => onSelect(d)}
                accessibilityLabel={d.toDateString()}
                style={[styles.cell, isSel && { backgroundColor: c.primary + '22', borderColor: c.primary }]}>
                <Text
                  style={{
                    color: inMonth ? c.text : c.textSecondary,
                    opacity: inMonth ? 1 : 0.5,
                    fontWeight: key === today ? '800' : '400',
                    textDecorationLine: key === today ? 'underline' : 'none',
                  }}>
                  {d.getDate()}
                </Text>
                <View style={styles.dots}>
                  {colors.slice(0, 4).map((col, i) => (
                    <View key={i} style={[styles.dot, { backgroundColor: col }]} />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontSize: 12, paddingBottom: 4 },
  cell: {
    flex: 1,
    aspectRatio: 1,
    maxHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 3,
  },
  dots: { flexDirection: 'row', gap: 2, height: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
