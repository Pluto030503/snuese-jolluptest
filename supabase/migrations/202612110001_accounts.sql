-- Run once in the dedicated project's SQL editor. No student plaintext is stored.
begin;
create table if not exists public.account_records (
  user_id uuid primary key references auth.users(id) on delete cascade,
  encrypted_payload jsonb not null,
  revision bigint not null default 1,
  updated_at timestamptz not null default now(),
  constraint ciphertext_format check (
    encrypted_payload ?& array['version','compression','data','iv']
    and encrypted_payload->>'version' = '1'
    and encrypted_payload->>'compression' in ('gzip','none')
    and jsonb_typeof(encrypted_payload->'data')='string'
    and length(encrypted_payload->>'data') between 1 and 41943040
    and length(encrypted_payload->>'iv')=16
  )
);
alter table public.account_records enable row level security;
revoke all on public.account_records from anon,authenticated;
grant select,insert on public.account_records to authenticated;
grant update(encrypted_payload) on public.account_records to authenticated;
create policy "read own encrypted record" on public.account_records for select to authenticated using ((select auth.uid())=user_id);
create policy "create own encrypted record" on public.account_records for insert to authenticated with check ((select auth.uid())=user_id and revision=1);
create policy "change own encrypted record" on public.account_records for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create function public.advance_record_revision() returns trigger language plpgsql set search_path='' as $$
begin new.revision:=old.revision+1;new.updated_at:=now();return new;end;
$$;
create trigger advance_record_revision before update on public.account_records for each row execute function public.advance_record_revision();
revoke all on function public.advance_record_revision() from public,anon,authenticated;

create schema if not exists app_private;
revoke all on schema app_private from public,anon,authenticated;
create table if not exists app_private.signup_quota (bucket text primary key, attempts integer not null, expires_at timestamptz not null);
create function public.consume_signup_quota(p_bucket text) returns boolean language plpgsql security definer set search_path='' as $$
declare attempts_now integer;
begin
  if p_bucket !~ '^[a-f0-9]{64}$' then return false;end if;
  delete from app_private.signup_quota where expires_at<now();
  insert into app_private.signup_quota as q values(p_bucket,1,now()+interval '1 hour')
    on conflict(bucket) do update set attempts=q.attempts+1 returning attempts into attempts_now;
  return attempts_now<=200; -- Allow a 140-student cohort sharing a campus NAT to sign up.
end;
$$;
revoke all on function public.consume_signup_quota(text) from public,anon,authenticated;
grant execute on function public.consume_signup_quota(text) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('account-documents','account-documents',false,41943040,array['application/json'])
on conflict(id) do nothing;
create policy "read own encrypted attachments" on storage.objects for select to authenticated using (bucket_id='account-documents' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "create own encrypted attachments" on storage.objects for insert to authenticated with check (
  bucket_id='account-documents' and (storage.foldername(name))[1]=(select auth.uid())::text
  and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.json$'
);
commit;
