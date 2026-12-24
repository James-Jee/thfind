-- Cover frequently joined foreign keys used by investor and company discovery views.
create index if not exists funding_round_investors_investor_idx on public.funding_round_investors (investor_id);
create index if not exists funding_rounds_lead_investor_idx on public.funding_rounds (lead_investor_id);
create index if not exists funding_rounds_source_idx on public.funding_rounds (source_id);
create index if not exists organization_candidates_matched_org_idx on public.organization_candidates (matched_organization_id);
create index if not exists organization_candidates_source_registry_idx on public.organization_candidates (source_registry_id);
