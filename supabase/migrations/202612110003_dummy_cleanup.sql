-- Only the server-owned app_metadata marker can opt an account into this policy.
begin;
create or replace function app_private.delete_expired_dummy_accounts()
returns bigint language plpgsql security definer set search_path='' as $$
declare deleted_count bigint;
begin
  delete from auth.users
  where email ~ '^[a-f0-9]{64}@accounts[.]invalid$'
    and raw_app_meta_data->>'simulator_dummy' = 'true'
    and position('vaweniovaerpo' in coalesce(raw_app_meta_data->>'dummy_identity','')) > 0
    and created_at <= now() - interval '1 day';
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;
revoke all on function app_private.delete_expired_dummy_accounts() from public, anon, authenticated, service_role;
select cron.schedule('delete-expired-simulator-dummies','7 * * * *',
  'select app_private.delete_expired_dummy_accounts();');
commit;
