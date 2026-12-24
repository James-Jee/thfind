import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "https://thefind.kr",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
};
const slugify = (value: string) => value.toLowerCase().normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9가-힣]+/g, "-")
  .replace(/^-|-$/g, "").slice(0, 64) || "organization";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!["GET", "POST", "PATCH"].includes(req.method)) return json({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return json({ error: "Function secrets are not configured" }, 500);
  const auth = req.headers.get("Authorization") ?? "";
  const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user || user.app_metadata?.role !== "admin") return json({ error: "Admin access required" }, 403);
  const db = createClient(url, service);

  if (req.method === "GET") {
    const [{ data, error }, { data: candidates, error: candidateError }] = await Promise.all([
      db.from("organizations")
        .select("id,name,name_ko,slug,organization_type,website_url,description,headquarters,logo_url,publication_status,verification_status,data_confidence,last_verified_at,created_at,products(id)")
        .order("updated_at", { ascending: false }).limit(500),
      db.from("organization_candidates")
        .select("id,organization_name,name_ko,website_url,normalized_domain,organization_type,description,review_status,confidence,reviewer_note,discovered_at,matched_organization_id,source_registry_id,source:discovery_sources(source_name,source_url)")
        .order("discovered_at", { ascending: false }).limit(500),
    ]);
    if (error || candidateError) return json({ error: error?.message ?? candidateError?.message }, 500);
    return json({ organizations: data ?? [], candidates: candidates ?? [] });
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON body" }, 400); }

  if (req.method === "POST") {
    if (body.mode === "candidate") {
      const candidateName = typeof body.name === "string" ? body.name.trim() : "";
      if (candidateName.length < 2 || candidateName.length > 160) return json({ error: "기업명은 2~160자로 입력해 주세요." }, 400);
      const candidateUrl = typeof body.website_url === "string" ? body.website_url.trim() : "";
      let canonicalCandidateUrl: string | null = null;
      let candidateDomain: string | null = null;
      if (candidateUrl) {
        try { const parsed = new URL(candidateUrl); if (parsed.protocol !== "https:") throw new Error(); canonicalCandidateUrl = parsed.origin; candidateDomain = parsed.hostname.replace(/^www\./, ""); }
        catch { return json({ error: "공식 웹사이트는 유효한 HTTPS 주소여야 합니다." }, 400); }
      }
      const orgType = ["company", "startup", "research_org", "public_org", "other"].includes(String(body.organization_type)) ? String(body.organization_type) : "company";
      const { data: candidate, error } = await db.from("organization_candidates").insert({
        organization_name: candidateName,
        name_ko: typeof body.name_ko === "string" ? body.name_ko.trim() || null : null,
        website_url: canonicalCandidateUrl, normalized_domain: candidateDomain,
        organization_type: orgType,
        description: typeof body.description === "string" ? body.description.trim().slice(0, 5000) || null : null,
        source_registry_id: typeof body.source_registry_id === "string" ? body.source_registry_id : null,
        raw_payload: { submitted_via: "admin_company_discovery" },
        review_status: "pending",
      }).select("id,organization_name,review_status").single();
      if (error || !candidate) return json({ error: error?.message ?? "기업 후보 등록 실패" }, 500);
      return json({ ok: true, candidate }, 201);
    }
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const website = typeof body.website_url === "string" ? body.website_url.trim() : "";
    if (name.length < 2 || name.length > 160) return json({ error: "기업명은 2~160자로 입력해 주세요." }, 400);
    let canonical = "";
    try {
      const parsed = new URL(website);
      if (parsed.protocol !== "https:") throw new Error("https required");
      canonical = parsed.origin;
    } catch { return json({ error: "공식 웹사이트는 유효한 HTTPS 주소여야 합니다." }, 400); }
    const orgType = ["company", "startup", "research_org", "public_org", "other"].includes(String(body.organization_type)) ? String(body.organization_type) : "company";
    const slugBase = slugify(name);
    const slug = slugBase + "-" + crypto.randomUUID().slice(0, 8);
    const { data: org, error } = await db.from("organizations").insert({
      name, name_ko: typeof body.name_ko === "string" ? body.name_ko.trim() || null : null,
      slug, organization_type: orgType, website_url: canonical,
      description: typeof body.description === "string" ? body.description.trim().slice(0, 5000) || null : null,
      headquarters: typeof body.headquarters === "string" ? body.headquarters.trim().slice(0, 120) || null : null,
      publication_status: "draft", verification_status: "unverified", country_code: "KR",
    }).select("id,name,slug").single();
    if (error || !org) return json({ error: error?.message ?? "Organization creation failed" }, 500);
    const domain = new URL(canonical).hostname.replace(/^www\./, "");
    const { data: source, error: sourceError } = await db.from("sources").insert({
      source_type: "official_website", source_name: name + " 공식 웹사이트",
      url: canonical, domain, publisher: name, reliability_level: 3,
      is_public: false, notes: "관리자 등록 기업의 공식 웹사이트. 기업 신원 및 공개 정보 확인 대기.",
    }).select("id").single();
    if (sourceError || !source) {
      await db.from("organizations").delete().eq("id", org.id);
      return json({ error: sourceError?.message ?? "Source creation failed" }, 500);
    }
    const { error: evidenceError } = await db.from("evidence").insert({
      organization_id: org.id, source_id: source.id, field_key: "organization_identity",
      observed_value: { name, website_url: canonical }, verification_status: "unverified",
      is_public: false, reviewer_note: "공식 사이트의 기업명·운영 주체 확인 후 검증 처리 필요.",
    });
    if (evidenceError) {
      await db.from("sources").delete().eq("id", source.id);
      await db.from("organizations").delete().eq("id", org.id);
      return json({ error: evidenceError.message }, 500);
    }
    return json({ ok: true, organization: org, publication_status: "draft" }, 201);
  }

  const id = typeof body.id === "string" ? body.id : "";
  const action = typeof body.action === "string" ? body.action : "update";
  if (!id) return json({ error: "id is required" }, 400);
  if (action === "update_candidate") {
    const candidateId = typeof body.candidate_id === "string" ? body.candidate_id : "";
    if (!candidateId) return json({ error: "candidate_id is required" }, 400);
    const patch: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim().length >= 2) patch.organization_name = body.name.trim().slice(0,160);
    if ("name_ko" in body) patch.name_ko = typeof body.name_ko === "string" ? body.name_ko.trim() || null : null;
    if ("website_url" in body) {
      const raw = typeof body.website_url === "string" ? body.website_url.trim() : "";
      if (raw) {
        try { const parsed = new URL(raw); if (parsed.protocol !== "https:") throw new Error(); patch.website_url = parsed.origin; patch.normalized_domain = parsed.hostname.replace(/^www\./, ""); }
        catch { return json({ error: "공식 웹사이트는 유효한 HTTPS 주소여야 합니다." }, 400); }
      } else { patch.website_url = null; patch.normalized_domain = null; }
    }
    if ("description" in body) patch.description = typeof body.description === "string" ? body.description.trim().slice(0,5000) || null : null;
    if (typeof body.organization_type === "string" && ["company","startup","research_org","public_org","other"].includes(body.organization_type)) patch.organization_type = body.organization_type;
    const { data, error } = await db.from("organization_candidates").update(patch).eq("id",candidateId).select("id,organization_name,website_url,review_status").single();
    if (error) return json({ error: error.message },400);
    return json({ ok:true,candidate:data });
  }
  if (action === "review_candidate") {
    const candidateId = typeof body.candidate_id === "string" ? body.candidate_id : "";
    const status = typeof body.review_status === "string" ? body.review_status : "";
    if (!candidateId || !["pending","researching","approved","hold","rejected","duplicate"].includes(status)) return json({ error: "유효하지 않은 후보 상태입니다." }, 400);
    const { data, error } = await db.from("organization_candidates").update({
      review_status: status, reviewed_at: new Date().toISOString(),
      reviewer_note: typeof body.reviewer_note === "string" ? body.reviewer_note.trim() || null : null,
    }).eq("id", candidateId).select("id,organization_name,review_status").single();
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true, candidate: data });
  }
  if (action === "promote_candidate") {
    const candidateId = typeof body.candidate_id === "string" ? body.candidate_id : "";
    if (!candidateId) return json({ error: "candidate_id is required" }, 400);
    const { data: candidate, error: candidateError } = await db.from("organization_candidates")
      .select("id,organization_name,name_ko,website_url,organization_type,description,review_status,matched_organization_id")
      .eq("id", candidateId).single();
    if (candidateError || !candidate) return json({ error: "기업 후보를 찾을 수 없습니다." }, 404);
    if (candidate.matched_organization_id) return json({ ok: true, already_promoted: true, organization_id: candidate.matched_organization_id });
    if (candidate.review_status !== "approved") return json({ error: "조사 승인된 기업 후보만 초안으로 전환할 수 있습니다." }, 409);
    if (!candidate.website_url) return json({ error: "공식 HTTPS 웹사이트를 확인한 후 후보 정보를 수정하고 다시 시도해 주세요." }, 409);
    const website = new URL(candidate.website_url);
    const orgSlug = slugify(candidate.organization_name) + "-" + candidate.id.slice(0, 8);
    const { data: org, error } = await db.from("organizations").insert({
      name: candidate.organization_name, name_ko: candidate.name_ko,
      slug: orgSlug, organization_type: candidate.organization_type,
      website_url: website.origin, description: candidate.description,
      publication_status: "draft", verification_status: "unverified", country_code: "KR",
    }).select("id,name,slug").single();
    if (error || !org) return json({ error: error?.message ?? "기업 초안 생성 실패" }, 500);
    const { data: source, error: sourceError } = await db.from("sources").insert({
      source_type: "official_website", source_name: candidate.organization_name + " 공식 웹사이트",
      url: website.origin, domain: website.hostname.replace(/^www\./, ""),
      publisher: candidate.organization_name, reliability_level: 3, is_public: false,
      notes: "기업 후보에서 전환된 공식 웹사이트 근거. 운영 주체 확인 대기.",
    }).select("id").single();
    if (sourceError || !source) {
      await db.from("organizations").delete().eq("id", org.id);
      return json({ error: sourceError?.message ?? "출처 생성 실패" }, 500);
    }
    const { error: evidenceError } = await db.from("evidence").insert({
      organization_id: org.id, source_id: source.id, field_key: "organization_identity",
      observed_value: { name: candidate.organization_name, website_url: website.origin },
      verification_status: "unverified", is_public: false,
      reviewer_note: "공식 사이트의 기업 신원과 제품·사업 정보를 추가 검증해야 합니다.",
    });
    if (evidenceError) {
      await db.from("sources").delete().eq("id", source.id);
      await db.from("organizations").delete().eq("id", org.id);
      return json({ error: evidenceError.message }, 500);
    }
    const { error: updateError } = await db.from("organization_candidates").update({
      matched_organization_id: org.id, reviewer_note: "기업 초안 프로필 생성 완료. 공식 근거 검증 후 공개 가능.",
    }).eq("id", candidateId);
    if (updateError) return json({ error: updateError.message, organization_id: org.id }, 500);
    return json({ ok: true, organization_id: org.id, publication_status: "draft" });
  }
  if (action === "update") {
    const patch: Record<string, unknown> = {};
    for (const key of ["name", "name_ko", "description", "headquarters", "logo_url"]) {
      if (key in body) patch[key] = typeof body[key] === "string" ? String(body[key]).trim() || null : null;
    }
    if (typeof body.organization_type === "string" && ["company", "startup", "research_org", "public_org", "other"].includes(body.organization_type)) patch.organization_type = body.organization_type;
    if (typeof body.data_confidence === "number" && body.data_confidence >= 0 && body.data_confidence <= 100) patch.data_confidence = body.data_confidence;
    const { data, error } = await db.from("organizations").update(patch).eq("id", id)
      .select("id,name,slug,publication_status,verification_status,data_confidence").single();
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true, organization: data });
  }
  if (action === "verify") {
    const { data: evidenceRows, error: evidenceError } = await db.from("evidence").select("id,source_id")
      .eq("organization_id", id);
    if (evidenceError || !evidenceRows?.length) return json({ error: "기업 신원 근거 자료가 없습니다." }, 409);
    const now = new Date().toISOString();
    const { error: updateEvidenceError } = await db.from("evidence").update({
      verification_status: "official_verified", verified_at: now, is_public: true,
      reviewer_note: "관리자 검토를 통해 기업 공식 사이트 및 연결된 출처의 내용을 확인함.",
    }).eq("organization_id", id);
    if (updateEvidenceError) return json({ error: updateEvidenceError.message }, 500);
    const sourceIds = evidenceRows.map((row) => row.source_id).filter((value): value is string => Boolean(value));
    if (sourceIds.length) {
      const { error: sourceUpdateError } = await db.from("sources").update({ is_public: true }).in("id", sourceIds);
      if (sourceUpdateError) return json({ error: sourceUpdateError.message }, 500);
    }
    const { error } = await db.from("organizations").update({
      verification_status: "official_verified", data_confidence: 90, last_verified_at: now,
    }).eq("id", id);
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true, verification_status: "official_verified", data_confidence: 90, verified_evidence_count: evidenceRows.length });
  }
  if (action === "publish") {
    const { data: org, error: orgError } = await db.from("organizations").select("id,verification_status")
      .eq("id", id).single();
    if (orgError || !org) return json({ error: "기업을 찾을 수 없습니다." }, 404);
    if (!["official_verified", "cross_verified"].includes(org.verification_status)) return json({ error: "공식 확인이 완료된 기업만 공개할 수 있습니다." }, 409);
    const { data: proof } = await db.from("evidence").select("id").eq("organization_id", id)
      .in("verification_status", ["official_verified", "cross_verified"]).limit(1);
    if (!proof?.length) return json({ error: "검증된 근거 자료가 없어 공개할 수 없습니다." }, 409);
    const { error } = await db.from("organizations").update({ publication_status: "published" }).eq("id", id);
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true, publication_status: "published" });
  }
  if (action === "archive") {
    const { error } = await db.from("organizations").update({ publication_status: "archived" }).eq("id", id);
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true, publication_status: "archived" });
  }
  return json({ error: "Unsupported action" }, 400);
});
