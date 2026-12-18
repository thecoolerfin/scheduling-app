-- Scheduling App: initial schema.
-- Run in the Supabase SQL editor, or with `supabase db push`.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'New user',
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  color text not null default '#3B82F6' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  invite_code text not null unique
    default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  -- Points at profiles (not auth.users) so the API can join member names.
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  -- Per-group opt-in. Alerts still need alert_settings.alerts_enabled.
  alerts_enabled boolean not null default true,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id);

-- urgency: 0 = low, 1 = normal, 2 = high, 3 = critical
create table public.events (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  notes text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  urgency smallint not null default 1 check (urgency between 0 and 3),
  -- Optional override of the group colour.
  color text check (color is null or color ~ '^#[0-9A-Fa-f]{6}$'),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);
create index events_group_start_idx on public.events (group_id, starts_at);

create table public.alert_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Master switch. Off by default: alarms only ring when the user asks for them.
  alerts_enabled boolean not null default false,
  -- Events at or above this urgency raise an alarm.
  urgency_threshold smallint not null default 2 check (urgency_threshold between 0 and 3),
  -- Minutes before the event start that the alarm rings.
  lead_minutes integer not null default 15 check (lead_minutes between 0 and 1440),
  quiet_start time,
  quiet_end time,
  critical_overrides_quiet boolean not null default true,
  timezone text not null default 'UTC',
  -- Secret for the iPhone Shortcuts alarm feed. Regenerate to revoke.
  feed_token uuid not null unique default gen_random_uuid(),
  updated_at timestamptz not null default now()
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- Stops the reminder job from pushing the same alarm twice.
create table public.reminders_sent (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  alarm_at timestamptz not null,
  sent_at timestamptz not null default now(),
  primary key (event_id, user_id, alarm_at)
);

-- ---------------------------------------------------------------------------
-- Helper functions and triggers
-- ---------------------------------------------------------------------------

create or replace function public.is_group_member(p_group uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from group_members where group_id = p_group and user_id = auth.uid()
  );
$$;

create or replace function public.is_group_owner(p_group uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from group_members
    where group_id = p_group and user_id = auth.uid() and role = 'owner'
  );
$$;

create or replace function public.shares_group_with(p_user uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from group_members a
    join group_members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and b.user_id = p_user
  );
$$;

-- New auth user: create a profile and default alert settings.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1))
  );
  insert into alert_settings (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- New group: the creator becomes its owner.
create or replace function public.handle_new_group()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into group_members (group_id, user_id, role) values (new.id, new.created_by, 'owner');
  return new;
end;
$$;

create trigger on_group_created
  after insert on public.groups
  for each row execute function public.handle_new_group();

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger events_touch before update on public.events
  for each row execute function public.touch_updated_at();
create trigger alert_settings_touch before update on public.alert_settings
  for each row execute function public.touch_updated_at();

-- Join a group with its invite code. Returns the group id.
create or replace function public.join_group(p_code text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_group uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  select id into v_group from groups where invite_code = upper(trim(p_code));
  if v_group is null then
    raise exception 'No group has that invite code';
  end if;
  insert into group_members (group_id, user_id)
  values (v_group, auth.uid())
  on conflict do nothing;
  return v_group;
end;
$$;

-- Owner only: issue a new invite code, so old links stop working.
create or replace function public.reset_invite_code(p_group uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_code text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
begin
  if not is_group_owner(p_group) then
    raise exception 'Only the group owner can reset the invite code';
  end if;
  update groups set invite_code = v_code where id = p_group;
  return v_code;
end;
$$;

-- Issue a new Shortcuts feed token, so the old link stops working.
create or replace function public.reset_feed_token()
returns uuid
language sql security definer set search_path = public
as $$
  update alert_settings set feed_token = gen_random_uuid()
  where user_id = auth.uid()
  returning feed_token;
$$;

-- ---------------------------------------------------------------------------
-- Alarm rules. The one place that decides who gets an alarm for what.
-- Used by the Android app, the Shortcuts feed and the web push reminder job.
-- ---------------------------------------------------------------------------

create or replace function public.alerts_for_user(
  p_user uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns table (
  event_id uuid,
  title text,
  group_id uuid,
  group_name text,
  color text,
  urgency smallint,
  starts_at timestamptz,
  alarm_at timestamptz,
  alarm_local timestamp
)
language sql stable security definer set search_path = public
as $$
  with s as (
    select * from alert_settings where user_id = p_user and alerts_enabled
  ),
  c as (
    select
      e.id, e.title, e.group_id, g.name as group_name,
      coalesce(e.color, g.color) as color,
      e.urgency, e.starts_at,
      e.starts_at - make_interval(mins => s.lead_minutes) as alarm_at,
      s.timezone, s.quiet_start, s.quiet_end, s.critical_overrides_quiet
    from s
    join group_members m on m.user_id = s.user_id and m.alerts_enabled
    join groups g on g.id = m.group_id
    join events e on e.group_id = g.id
    where e.urgency >= s.urgency_threshold
      and not e.all_day
  )
  select
    c.id, c.title, c.group_id, c.group_name, c.color, c.urgency, c.starts_at,
    c.alarm_at, (c.alarm_at at time zone c.timezone) as alarm_local
  from c
  where c.alarm_at >= p_from
    and c.alarm_at < p_to
    and (
      c.quiet_start is null or c.quiet_end is null or c.quiet_start = c.quiet_end
      or (c.urgency = 3 and c.critical_overrides_quiet)
      or not (
        case
          when c.quiet_start < c.quiet_end then
            (c.alarm_at at time zone c.timezone)::time >= c.quiet_start
            and (c.alarm_at at time zone c.timezone)::time < c.quiet_end
          else
            (c.alarm_at at time zone c.timezone)::time >= c.quiet_start
            or (c.alarm_at at time zone c.timezone)::time < c.quiet_end
        end
      )
    )
  order by c.alarm_at;
$$;

-- Not callable by clients directly: it takes any user id.
revoke execute on function public.alerts_for_user(uuid, timestamptz, timestamptz) from public, anon, authenticated;

-- Client wrapper: the signed-in user's own alarms for the next p_hours.
create or replace function public.my_upcoming_alerts(p_hours integer default 168)
returns table (
  event_id uuid,
  title text,
  group_id uuid,
  group_name text,
  color text,
  urgency smallint,
  starts_at timestamptz,
  alarm_at timestamptz,
  alarm_local timestamp
)
language sql stable security definer set search_path = public
as $$
  select * from alerts_for_user(auth.uid(), now(), now() + make_interval(hours => least(p_hours, 24 * 31)));
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.events enable row level security;
alter table public.alert_settings enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.reminders_sent enable row level security;

create policy "profiles: read self and group mates" on public.profiles
  for select to authenticated using (id = auth.uid() or shares_group_with(id));
create policy "profiles: update self" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "groups: members read" on public.groups
  for select to authenticated using (is_group_member(id) or created_by = auth.uid());
create policy "groups: anyone signed in creates" on public.groups
  for insert to authenticated with check (created_by = auth.uid());
create policy "groups: owner updates" on public.groups
  for update to authenticated using (is_group_owner(id)) with check (is_group_owner(id));
create policy "groups: owner deletes" on public.groups
  for delete to authenticated using (is_group_owner(id));

create policy "members: members read" on public.group_members
  for select to authenticated using (is_group_member(group_id));
-- Users change only their own row (the per-group alert toggle).
create policy "members: update own row" on public.group_members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Leave a group, or the owner removes someone.
create policy "members: leave or owner removes" on public.group_members
  for delete to authenticated using (user_id = auth.uid() or is_group_owner(group_id));

create policy "events: members read" on public.events
  for select to authenticated using (is_group_member(group_id));
create policy "events: members create" on public.events
  for insert to authenticated with check (is_group_member(group_id) and created_by = auth.uid());
create policy "events: members edit" on public.events
  for update to authenticated using (is_group_member(group_id)) with check (is_group_member(group_id));
create policy "events: members delete" on public.events
  for delete to authenticated using (is_group_member(group_id));

create policy "alert settings: own row" on public.alert_settings
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "push subscriptions: own rows" on public.push_subscriptions
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- reminders_sent: no policies, so only the service role can touch it.

-- Live updates for the calendar.
alter publication supabase_realtime add table public.events;

-- ---------------------------------------------------------------------------
-- Server-only helpers for the web push functions (service role only).
-- ---------------------------------------------------------------------------

-- Alarms due in a time window, for every user who has a web push subscription.
create or replace function public.due_push_alerts(p_from timestamptz, p_to timestamptz)
returns table (
  user_id uuid,
  event_id uuid,
  title text,
  group_name text,
  urgency smallint,
  starts_at timestamptz,
  alarm_at timestamptz,
  timezone text
)
language sql stable security definer set search_path = public
as $$
  select u.user_id, a.event_id, a.title, a.group_name, a.urgency, a.starts_at, a.alarm_at, s.timezone
  from (select distinct ps.user_id from push_subscriptions ps) u
  join alert_settings s on s.user_id = u.user_id
  cross join lateral alerts_for_user(u.user_id, p_from, p_to) a
  where not exists (
    select 1 from reminders_sent r
    where r.event_id = a.event_id and r.user_id = u.user_id and r.alarm_at = a.alarm_at
  );
$$;
revoke execute on function public.due_push_alerts(timestamptz, timestamptz) from public, anon, authenticated;

-- Members to tell right away about a new or changed event.
-- Same rules as alarms, minus the time window; quiet hours are checked against now.
create or replace function public.event_push_targets(p_event uuid, p_exclude uuid)
returns table (user_id uuid)
language sql stable security definer set search_path = public
as $$
  select m.user_id
  from events e
  join group_members m on m.group_id = e.group_id and m.alerts_enabled
  join alert_settings s on s.user_id = m.user_id and s.alerts_enabled
  where e.id = p_event
    and m.user_id is distinct from p_exclude
    and e.urgency >= s.urgency_threshold
    and exists (select 1 from push_subscriptions ps where ps.user_id = m.user_id)
    and (
      s.quiet_start is null or s.quiet_end is null or s.quiet_start = s.quiet_end
      or (e.urgency = 3 and s.critical_overrides_quiet)
      or not (
        case
          when s.quiet_start < s.quiet_end then
            (now() at time zone s.timezone)::time >= s.quiet_start
            and (now() at time zone s.timezone)::time < s.quiet_end
          else
            (now() at time zone s.timezone)::time >= s.quiet_start
            or (now() at time zone s.timezone)::time < s.quiet_end
        end
      )
    );
$$;
revoke execute on function public.event_push_targets(uuid, uuid) from public, anon, authenticated;
