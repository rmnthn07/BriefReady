-- Add 'shared' status and shared_at timestamp to final_briefs
-- for tracking when a brief version is shared with the client.

alter table final_briefs
  add column if not exists shared_at timestamptz;

do $$
declare
  c_name text;
begin
  select conname into c_name
  from pg_constraint
  where conrelid = 'final_briefs'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%awaiting_client%';

  if c_name is not null then
    execute format('alter table final_briefs drop constraint %I', c_name);
  end if;
end $$;

alter table final_briefs
  add constraint final_briefs_status_check
  check (status in (
    'draft',
    'shared',
    'awaiting_client',
    'changes_requested',
    'rejected',
    'final',
    'superseded'
  ));
