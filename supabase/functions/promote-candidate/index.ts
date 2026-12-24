import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9가-힣]+/g, "-").replace(/^-|-$/g, "").slice(0, 70) || "entity";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return Response.json({ error: "POST required" }, { status: 405, headers: cors });

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !serviceKey) return Response.json({ error: "Function secrets are not configured" }, { status: 500, headers: cors });

  const auth = req.headers.get("Authorization") ?? "";
  const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user || user.app_metadata?.role !== "admin") {
    return Response.json({ error: "Admin access required" }, { status: 403, headers: cors });
  }

  let body: { candidate_id?: string };
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid JSON body" }, { status: 400, headers: cors }); }
  if (!body.candidate_id) return Response.json({ error: "candidate_id is required" }, { status: 400, headers: cors });

  const db = createClient(url, serviceKey);
  const { data: candidate, error: candidateError } = await db.from("discovered_candidates")
    .select("id,candidate_type,candidate_name,candidate_url,normalized_domain,organization_name,description,raw_payload,review_status,matched_product_id,matched_organization_id")
    .eq("id", body.candidate_id).single();
  if (candidateError || !candidate) return Response.json({ error: candidateError?.message ?? "Candidate not found" }, { status: 404, headers: cors });
  if (candidate.review_status !== "approved") return Response.json({ error: "Candidate must be approved before promotion" }, { status: 409, headers: cors });
  if (candidate.matched_product_id) return Response.json({ ok: true, already_promoted: true, product_id: candidate.matched_product_id, organization_id: candidate.matched_organization_id }, { headers: cors });
  if (candidate.raw_payload?.press_release_lead === true) return Response.json({ error: "기사·보도자료 후보는 제품 공식 페이지 URL을 별도로 확인한 뒤 수동 후보로 다시 등록해야 합니다. 기사 URL을 제품 공식 URL로 사용하지 않습니다." }, { status: 409, headers: cors });

  let site: URL | null = null;
  try {
    if (!candidate.candidate_url) throw new Error("missing URL");
    site = new URL(candidate.candidate_url);
    if (site.protocol !== "https:" || !site.hostname || site.username || site.password) throw new Error("invalid URL");
  } catch {
    return Response.json({ error: "HTTPS 공식 제품 URL이 확인된 후보만 초안 프로필로 전환할 수 있습니다." }, { status: 409, headers: cors });
  }
  const orgName = candidate.organization_name?.trim() || candidate.normalized_domain || site.hostname || "Unknown organization";
  const orgWebsite = site ? `${site.protocol}//${site.host}` : null;

  let organizationId = candidate.matched_organization_id as string | null;
  if (!organizationId && orgWebsite) {
    const { data: existingOrg } = await db.from("organizations").select("id").eq("website_url", orgWebsite).limit(1).maybeSingle();
    organizationId = existingOrg?.id ?? null;
  }
  if (!organizationId) {
    const orgSlug = `${slugify(orgName)}-${candidate.id.slice(0, 8)}`;
    const { data: org, error } = await db.from("organizations").insert({
      name: orgName, name_ko: orgName, slug: orgSlug, website_url: orgWebsite,
      organization_type: "company", country_code: "KR",
      publication_status: "draft", verification_status: "unverified",
    }).select("id").single();
    if (error || !org) return Response.json({ error: "Organization creation failed: " + (error?.message ?? "unknown") }, { status: 500, headers: cors });
    organizationId = org.id;
  }

  const productSlug = `${slugify(candidate.candidate_name)}-${candidate.id.slice(0, 8)}`;
  const { data: product, error: productError } = await db.from("products").insert({
    organization_id: organizationId,
    product_type: candidate.candidate_type,
    name: candidate.candidate_name,
    name_ko: candidate.candidate_name,
    slug: productSlug,
    description: candidate.description,
    official_url: candidate.candidate_url,
    country_code: "KR",
    domestic_classification: "developed_in_korea",
    publication_status: "draft",
    verification_status: "unverified",
  }).select("id").single();
  if (productError || !product) return Response.json({ error: "Product creation failed: " + (productError?.message ?? "unknown"), organization_id: organizationId }, { status: 500, headers: cors });

  if (candidate.candidate_type === "ai_agent") {
    const { error } = await db.from("agents").insert({
      product_id: product.id, organization_id: organizationId,
      name: candidate.candidate_name, name_ko: candidate.candidate_name,
      slug: productSlug, description: candidate.description,
      publication_status: "draft", verification_status: "unverified",
      autonomy_level: "unknown",
    });
    if (error) return Response.json({ error: "Agent profile creation failed: " + error.message, product_id: product.id }, { status: 500, headers: cors });
  }

  const evidenceUrl = (candidate.raw_payload as Record<string, unknown> | null)?.evidence_url;
  const evidenceLink = typeof evidenceUrl === "string" ? evidenceUrl : candidate.candidate_url;
  if (evidenceLink) {
    const { data: source, error: sourceError } = await db.from("sources").insert({
      source_type: "official_website", source_name: "Candidate source",
      url: evidenceLink, domain: new URL(evidenceLink).hostname.replace(/^www\./, ""),
      publisher: orgName, reliability_level: 3, is_public: false,
      notes: "Imported from approved discovery candidate. Verify source content before publication.",
    }).select("id").single();
    if (sourceError || !source) return Response.json({ error: "Source record creation failed: " + (sourceError?.message ?? "unknown"), product_id: product.id }, { status: 500, headers: cors });
    const { error: evidenceError } = await db.from("evidence").insert({
      product_id: product.id, organization_id: organizationId, source_id: source.id,
      field_key: "official_url_and_product_identity",
      observed_value: { candidate_name: candidate.candidate_name, candidate_url: candidate.candidate_url, organization_name: orgName },
      verification_status: "unverified", is_public: false,
      reviewer_note: "Candidate approval is not factual verification. Verify official identity and claims before publication.",
    });
    if (evidenceError) return Response.json({ error: "Evidence record creation failed: " + evidenceError.message, product_id: product.id }, { status: 500, headers: cors });
  }

  const { error: updateError } = await db.from("discovered_candidates").update({
    matched_product_id: product.id, matched_organization_id: organizationId,
    reviewer_note: "Promoted to draft organization/product profile; source evidence remains unverified.",
  }).eq("id", candidate.id);
  if (updateError) return Response.json({ error: "Candidate link update failed: " + updateError.message, product_id: product.id }, { status: 500, headers: cors });

  return Response.json({ ok: true, product_id: product.id, organization_id: organizationId, created_agent_profile: candidate.candidate_type === "ai_agent", publication_status: "draft" }, { headers: cors });
});
