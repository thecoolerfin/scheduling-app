import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { syncAlarms } from '@/lib/alarms';
import { useUserId } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { AlertSettings, CalEvent, MyGroup } from '@/lib/types';

type DataState = {
  groups: MyGroup[];
  events: CalEvent[];
  settings: AlertSettings | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  groupById: Record<string, MyGroup>;
};

const DataContext = createContext<DataState | null>(null);

/** Loads the user's groups, events (past 2 months to next 12) and settings, and keeps them live. */
export function DataProvider({ children }: { children: ReactNode }) {
  const userId = useUserId();
  const [groups, setGroups] = useState<MyGroup[]>([]);
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [settings, setSettings] = useState<AlertSettings | null>(null);
  // Which user the loaded data belongs to. Loading until it matches.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) return;
    const from = new Date();
    from.setMonth(from.getMonth() - 2);
    const to = new Date();
    to.setMonth(to.getMonth() + 12);

    const [m, e, s] = await Promise.all([
      supabase
        .from('group_members')
        .select('role, alerts_enabled, groups(*)')
        .eq('user_id', userId),
      supabase
        .from('events')
        .select('*')
        .gte('starts_at', from.toISOString())
        .lte('starts_at', to.toISOString())
        .order('starts_at'),
      supabase.from('alert_settings').select('*').eq('user_id', userId).maybeSingle(),
    ]);
    const err = m.error ?? e.error ?? s.error;
    setError(err ? err.message : null);

    type Row = { role: 'owner' | 'member'; alerts_enabled: boolean; groups: MyGroup | null };
    const rows = (m.data ?? []) as unknown as Row[];
    setGroups(
      rows
        .filter((r) => r.groups)
        .map((r) => ({ ...r.groups!, role: r.role, alerts_enabled: r.alerts_enabled }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    );
    setEvents((e.data ?? []) as CalEvent[]);
    setSettings((s.data as AlertSettings) ?? null);
    setLoadedFor(userId);
    syncAlarms().catch((x) => console.warn('alarm sync failed', x));
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    // State is only set after the fetch resolves, so no cascading render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    // Any change to an event the user can see triggers a reload.
    const channel = supabase
      .channel('events-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => refresh())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, refresh]);

  // Hide data left over from a previous user after sign-out.
  const loading = Boolean(userId) && loadedFor !== userId;
  const mine = Boolean(userId) && loadedFor === userId;
  const value = useMemo(() => {
    const g = mine ? groups : [];
    return {
      groups: g,
      events: mine ? events : [],
      settings: mine ? settings : null,
      loading,
      error,
      refresh,
      groupById: Object.fromEntries(g.map((x) => [x.id, x])),
    };
  }, [mine, groups, events, settings, loading, error, refresh]);
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData outside DataProvider');
  return ctx;
}

export function eventColor(e: CalEvent, groupById: Record<string, MyGroup>) {
  return e.color ?? groupById[e.group_id]?.color ?? '#9CA3AF';
}

/** Ask the server to push this event to members who opted in. Fire and forget. */
export function notifyEvent(eventId: string) {
  supabase.functions.invoke('notify-event', { body: { event_id: eventId } }).catch(() => {});
}
