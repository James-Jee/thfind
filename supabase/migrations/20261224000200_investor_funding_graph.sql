-- VC-style investor and funding-round entities for KAI.
create table if not exists public.investors (
 id uuid primary key default gen_random_uuid(),
 name text not null, name_ko text, slug text not null unique,
 investor_type text not null default 'other' check (investor_type in ('venture_capital','corporate_vc','accelerator','government','angel','other')),
 website_url text, description text, country_code char(2) not null default 'KR',
 publication_status public.publication_status not null default 'draft',
 verification_status public.verification_status not null default 'unverified',
 data_confidence numeric check (data_confidence between 0 and 100),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.funding_rounds (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 round_type text not null default 'undisclosed',
 announced_on date, amount numeric check (amount is null or amount >= 0),
 currency char(3) not null default 'KRW',
 valuation_amount numeric check (valuation_amount is null or valuation_amount >= 0),
 valuation_currency char(3), lead_investor_id uuid references public.investors(id) on delete set null,
 source_id uuid references public.sources(id) on delete set null,
 publication_status public.publication_status not null default 'draft',
 verification_status public.verification_status not null default 'unverified',
 notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check (currency ~ '^[A-Z]{3}$'),
 check (valuation_currency is null or valuation_currency ~ '^[A-Z]{3}$')
);
create table if not exists public.funding_round_investors (
 id uuid primary key default gen_random_uuid(),
 funding_round_id uuid not null references public.funding_rounds(id) on delete cascade,
 investor_id uuid not null references public.investors(id) on delete restrict,
 is_lead boolean not null default false, created_at timestamptz not null default now(),
 unique(funding_round_id, investor_id)
);
create unique index if not exists investors_name_lower_unique_idx on public.investors(lower(name));
create index if not exists funding_rounds_org_date_idx on public.funding_rounds(organization_id, announced_on desc);
create index if not exists funding_rounds_public_idx on public.funding_rounds(publication_status, verification_status);
create index if not exists funding_round_investors_round_idx on public.funding_round_investors(funding_round_id);
alter table public.investors enable row level security;
alter table public.funding_rounds enable row level security;
alter table public.funding_round_investors enable row level security;
create policy "public can read published investors" on public.investors for select to anon, authenticated using (publication_status='published');
create policy "public can read verified published funding rounds" on public.funding_rounds for select to anon, authenticated using (publication_status='published' and verification_status in ('official_verified','cross_verified') and exists (select 1 from public.organizations o where o.id=funding_rounds.organization_id and o.publication_status='published'));
create policy "public can read public funding round investors" on public.funding_round_investors for select to anon, authenticated using (exists (select 1 from public.funding_rounds f where f.id=funding_round_investors.funding_round_id and f.publication_status='published' and f.verification_status in ('official_verified','cross_verified')));
grant select on public.investors, public.funding_rounds, public.funding_round_investors to anon, authenticated;
