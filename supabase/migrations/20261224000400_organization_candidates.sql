-- Separate organization discovery from product/agent candidate records.
create table if not exists public.organization_candidates (
 id uuid primary key default gen_random_uuid(),
 organization_name text not null, name_ko text, website_url text, normalized_domain text,
 organization_type public.organization_type not null default 'company', description text,
 source_registry_id uuid references public.discovery_sources(id) on delete set null,
 raw_payload jsonb not null default '{}'::jsonb,
 review_status text not null default 'pending' check (review_status in ('pending','researching','approved','hold','rejected','duplicate')),
 matched_organization_id uuid references public.organizations(id) on delete set null,
 confidence numeric check (confidence is null or (confidence >= 0 and confidence <= 100)),
 reviewer_note text, discovered_at timestamptz not null default now(),
 reviewed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists organization_candidates_status_date_idx on public.organization_candidates(review_status,discovered_at desc);
create index if not exists organization_candidates_domain_idx on public.organization_candidates(normalized_domain);
alter table public.organization_candidates enable row level security;
create policy "admins manage organization candidates" on public.organization_candidates for all to authenticated
using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');
grant select,insert,update,delete on public.organization_candidates to authenticated;
create trigger set_updated_at before update on public.organization_candidates for each row execute function public.set_updated_at();

create trigger set_updated_at before update on public.organization_candidates for each row execute function public.set_updated_at();
