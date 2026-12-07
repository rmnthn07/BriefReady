-- Add updated_at to requirements and attach touch_updated_at() trigger
-- so the Requirements table can display accurate last-updated timestamps.

alter table requirements
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists requirements_touch on requirements;
create trigger requirements_touch
  before update on requirements
  for each row execute function touch_updated_at();
