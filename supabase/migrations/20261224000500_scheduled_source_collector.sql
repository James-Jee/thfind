-- Securely schedule the RSS/Atom/sitemap collector.
-- Provision these Vault secrets separately per environment before enabling the cron job:
--   kai_source_collector_hmac_key
--   kai_project_url
--   kai_publishable_key
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create or replace function public.verify_kai_source_collector_signature(
 p_timestamp text,
 p_body text,
 p_signature text
) returns boolean
language sql stable security invoker
set search_path = public, vault, extensions
as $$
 select coalesce(
   p_timestamp ~ '^[0-9]{10}$'
   and abs(extract(epoch from now())::bigint - p_timestamp::bigint) <= 300
   and encode(extensions.hmac(
     p_timestamp || '.' || p_body,
     (select decrypted_secret from vault.decrypted_secrets where name='kai_source_collector_hmac_key'),
     'sha256'
   ),'hex') = lower(p_signature),
   false
 );
$$;
revoke all on function public.verify_kai_source_collector_signature(text,text,text) from public, anon, authenticated;
grant execute on function public.verify_kai_source_collector_signature(text,text,text) to service_role;

select cron.unschedule(jobid) from cron.job where jobname='kai-source-collector-every-6-hours';
select cron.schedule(
 'kai-source-collector-every-6-hours',
 '0 */6 * * *',
 $job$
 with request as (
  select jsonb_build_object('job','scheduled') as payload,
   extract(epoch from clock_timestamp())::bigint::text as ts,
   (select decrypted_secret from vault.decrypted_secrets where name='kai_source_collector_hmac_key') as hmac_key,
   (select decrypted_secret from vault.decrypted_secrets where name='kai_project_url') as project_url,
   (select decrypted_secret from vault.decrypted_secrets where name='kai_publishable_key') as publishable_key
 )
 select net.http_post(
  url := request.project_url || '/functions/v1/source-collector',
  headers := jsonb_build_object(
   'Content-Type','application/json',
   'apikey',request.publishable_key,
   'x-kai-timestamp',request.ts,
   'x-kai-signature',encode(extensions.hmac(request.ts || '.' || request.payload::text,request.hmac_key,'sha256'),'hex')
  ),
  body := request.payload,
  timeout_milliseconds := 20000
 ) from request;
 $job$
);
