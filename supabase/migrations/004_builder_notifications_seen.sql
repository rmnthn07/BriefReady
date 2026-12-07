-- Track when a builder last opened notifications in the dashboard header
-- so unread client/approval events can be counted accurately.

alter table builders
  add column if not exists notifications_seen_at timestamptz;
