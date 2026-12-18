import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

import { WEB_URL } from '@/lib/supabase';

export const PENDING_INVITE_KEY = 'pending-invite-code';

/** A link friends can open to join. Prefers the hosted web app, which works on every phone. */
export function inviteLink(code: string) {
  if (WEB_URL) return `${WEB_URL}/join?code=${code}`;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/join?code=${code}`;
  }
  return Linking.createURL('/join', { queryParams: { code } });
}
