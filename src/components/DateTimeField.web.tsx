import { createElement } from 'react';
import { View } from 'react-native';

import { T } from '@/components/ui';
import { usePalette } from '@/constants/theme';
import { dayKey, formatTime } from '@/lib/dates';

type Props = {
  label: string;
  value: Date;
  onChange: (d: Date) => void;
  mode: 'date' | 'time';
};

/** Browser-native date or time input. */
export function DateTimeField({ label, value, onChange, mode }: Props) {
  const c = usePalette();
  return (
    <View style={{ gap: 6, flex: 1 }}>
      <T muted size={13}>
        {label}
      </T>
      {createElement('input', {
        type: mode,
        value: mode === 'date' ? dayKey(value) : formatTime(value),
        onChange: (e: { target: { value: string } }) => {
          const v = e.target.value;
          if (!v) return;
          const d = new Date(value);
          if (mode === 'date') {
            const [y, m, day] = v.split('-').map(Number);
            d.setFullYear(y, m - 1, day);
          } else {
            const [h, min] = v.split(':').map(Number);
            d.setHours(h, min, 0, 0);
          }
          onChange(d);
        },
        style: {
          fontSize: 16,
          padding: '10px 12px',
          borderRadius: 10,
          border: `1px solid ${c.border}`,
          background: c.card,
          color: c.text,
          fontFamily: 'inherit',
        },
      })}
    </View>
  );
}
