import { useColorScheme } from 'react-native';

export const Colors = {
  light: {
    text: '#111827',
    textSecondary: '#6B7280',
    background: '#F9FAFB',
    card: '#FFFFFF',
    border: '#E5E7EB',
    primary: '#2563EB',
    primaryText: '#FFFFFF',
    danger: '#DC2626',
  },
  dark: {
    text: '#F9FAFB',
    textSecondary: '#9CA3AF',
    background: '#0B0F17',
    card: '#151B26',
    border: '#273042',
    primary: '#3B82F6',
    primaryText: '#FFFFFF',
    danger: '#F87171',
  },
} as const;

export type Palette = { [K in keyof typeof Colors.light]: string };

export function usePalette(): Palette {
  return Colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

export const URGENCY_COLORS = ['#9CA3AF', '#3B82F6', '#F59E0B', '#DC2626'] as const;

export const MaxContentWidth = 720;
