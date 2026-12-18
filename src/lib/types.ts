export type Urgency = 0 | 1 | 2 | 3;

export const URGENCY_LABELS = ['Low', 'Normal', 'High', 'Critical'] as const;
export const URGENCY_ICONS = ['·', '•', '!', '‼'] as const;

export const GROUP_COLORS = [
  '#3B82F6', '#EF4444', '#10B981', '#F59E0B',
  '#8B5CF6', '#EC4899', '#14B8A6', '#F97316',
  '#6366F1', '#84CC16', '#06B6D4', '#78716C',
] as const;

export type Group = {
  id: string;
  name: string;
  color: string;
  invite_code: string;
  created_by: string;
  created_at: string;
};

export type Membership = {
  group_id: string;
  user_id: string;
  role: 'owner' | 'member';
  alerts_enabled: boolean;
};

export type MyGroup = Group & { role: 'owner' | 'member'; alerts_enabled: boolean };

export type Member = Membership & { profiles: { display_name: string } | null };

export type CalEvent = {
  id: string;
  group_id: string;
  title: string;
  notes: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  urgency: Urgency;
  color: string | null;
  created_by: string;
};

export type AlertSettings = {
  user_id: string;
  alerts_enabled: boolean;
  urgency_threshold: Urgency;
  lead_minutes: number;
  quiet_start: string | null;
  quiet_end: string | null;
  critical_overrides_quiet: boolean;
  timezone: string;
  feed_token: string;
};

export type UpcomingAlert = {
  event_id: string;
  title: string;
  group_id: string;
  group_name: string;
  color: string;
  urgency: Urgency;
  starts_at: string;
  alarm_at: string;
  alarm_local: string;
};
