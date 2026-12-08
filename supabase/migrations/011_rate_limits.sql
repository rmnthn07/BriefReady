-- Database-backed rate limiter for serverless deployments.
-- Keyed by composite key (e.g. "login:ip:<addr>" or "login:email:<hash>") and fixed time window.

create table if not exists public.rate_limits (
  key          text primary key,
  count        integer not null default 1,
  window_start timestamptz not null default now()
);

alter table public.rate_limits enable row level security;

grant all privileges on table public.rate_limits to service_role;

create or replace function public.check_rate_limit(
  p_key text,
  p_max_requests integer,
  p_window_seconds integer
) returns boolean
language plpgsql
as $$
declare
  v_now timestamptz := now();
  v_count integer;
begin
  insert into public.rate_limits (key, count, window_start)
  values (p_key, 1, v_now)
  on conflict (key) do update
  set
    count = case
      when rate_limits.window_start + make_interval(secs => p_window_seconds) <= v_now
        then 1
      else rate_limits.count + 1
    end,
    window_start = case
      when rate_limits.window_start + make_interval(secs => p_window_seconds) <= v_now
        then v_now
      else rate_limits.window_start
    end
  returning count into v_count;

  return v_count <= p_max_requests;
end;
$$;

grant execute on function public.check_rate_limit(text, integer, integer) to service_role;

notify pgrst, 'reload schema';
