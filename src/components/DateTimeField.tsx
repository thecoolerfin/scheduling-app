import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { T } from '@/components/ui';
import { usePalette } from '@/constants/theme';
import { formatTime } from '@/lib/dates';

type Props = {
  label: string;
  value: Date;
  onChange: (d: Date) => void;
  mode: 'date' | 'time';
};

/** Native date or time picker. The web version is DateTimeField.web.tsx. */
export function DateTimeField({ label, value, onChange, mode }: Props) {
  const c = usePalette();

  if (Platform.OS === 'ios') {
    return (
      <View style={{ gap: 6 }}>
        <T muted size={13}>
          {label}
        </T>
        <DateTimePicker
          value={value}
          mode={mode}
          is24Hour
          onValueChange={(_e, d) => onChange(d)}
          style={{ alignSelf: 'flex-start' }}
        />
      </View>
    );
  }

  const text =
    mode === 'date'
      ? value.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
      : formatTime(value);

  return (
    <View style={{ gap: 6, flex: 1 }}>
      <T muted size={13}>
        {label}
      </T>
      <Pressable
        onPress={() =>
          DateTimePickerAndroid.open({
            value,
            mode,
            is24Hour: true,
            onValueChange: (_e, d) => onChange(d),
          })
        }
        style={[styles.box, { borderColor: c.border, backgroundColor: c.card }]}>
        <T>{text}</T>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 12 },
});
