-- Enforce URL-level idempotency for discovery leads.
create unique index if not exists discovered_candidates_candidate_url_unique_idx
on public.discovered_candidates(lower(candidate_url))
where candidate_url is not null;
