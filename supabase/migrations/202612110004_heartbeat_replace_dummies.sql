-- Supersedes 202612110003: retire synthetic-account cleanup, preserve annual cleanup.
begin;
do $$
declare job bigint;
begin
  for job in select jobid from cron.job where jobname='delete-expired-simulator-dummies'
  loop perform cron.unschedule(job); end loop;
end $$;
drop function if exists app_private.delete_expired_dummy_accounts();

-- A constant-only, invoker function exposes no student tables or elevated access.
create or replace function public.heartbeat_rpc()
returns integer language sql stable security invoker set search_path='' as $$select 1;$$;
revoke all on function public.heartbeat_rpc() from public, anon, authenticated;
grant execute on function public.heartbeat_rpc() to anon;
commit;
