-- Dedicated project only. Daily cleanup uses Auth's server-controlled sign-in time.
begin;
create extension if not exists pg_cron;

create or replace function app_private.delete_inactive_accounts()
returns bigint language plpgsql security definer set search_path='' as $$
declare deleted_count bigint;
begin
  -- DELETE rechecks its predicate after waiting on a concurrent sign-in row lock.
  -- Limit this policy to simulator identities, including accounts which never signed in.
  delete from auth.users
  where email ~ '^[a-f0-9]{64}@accounts[.]invalid$'
    and coalesce(last_sign_in_at, created_at) <= now() - interval '1 year';
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;
revoke all on function app_private.delete_inactive_accounts() from public, anon, authenticated, service_role;

-- Daily 03:23 Asia/Seoul, at most one day after the one-year anniversary.
select cron.schedule('delete-inactive-simulator-accounts', '23 18 * * *',
  'select app_private.delete_inactive_accounts();');
commit;
