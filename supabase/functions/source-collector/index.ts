// Supabase Edge Function: source-collector
// Collects discovery leads only from explicitly configured RSS/Atom feeds and XML sitemaps.
// It does not crawl association member directories or arbitrary HTML pages.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-kai-timestamp, x-kai-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function decodeXml(value: string) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_match, decimal) => String.fromCodePoint(Number(decimal)))
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/\s+/g, " ")
    .trim();
}
function tagText(block: string, tag: string) {
  const match = block.match(new RegExp(`<(?:[\\w.-]+:)?${tag}\\b[^>]*>([\\s\\S]*?)</(?:[\\w.-]+:)?${tag}\\s*>`, "i"));
  return decodeXml(match?.[1] ?? "");
}
function attribute(tag: string, name: string) {
  const match = tag.match(new RegExp(`${name}\\s*=\\s*["']([^"']+)["']`, "i"));
  return decodeXml(match?.[1] ?? "");
}
function hostOf(value: string) {
  try { return new URL(value).hostname.toLowerCase().replace(/^www\./, ""); }
  catch { return null; }
}
function inferType(title: string): "ai_product" | "ai_agent" | "model_api" | "developer_platform" {
  const t = title.toLowerCase();
  if (/agent|에이전트|autonomous|workflow automation/.test(t)) return "ai_agent";
  if (/model|llm|api|foundation model|언어모델/.test(t)) return "model_api";
  if (/developer|sdk|framework|개발 플랫폼/.test(t)) return "developer_platform";
  return "ai_product";
}
function parseFeed(xml: string) {
  const rss = [...xml.matchAll(/<(?:[\w.-]+:)?item\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?item\s*>/gi)].map((match) => ({
    title: tagText(match[1], "title"),
    url: tagText(match[1], "link"),
    summary: tagText(match[1], "description"),
    published_at: tagText(match[1], "pubDate"),
  }));
  const atom = [...xml.matchAll(/<(?:[\w.-]+:)?entry\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?entry\s*>/gi)].map((match) => {
    const links = [...match[1].matchAll(/<(?:[\w.-]+:)?link\b[^>]*>/gi)].map((x) => x[0]);
    const link = links.find((x) => attribute(x, "rel") === "alternate") ?? links[0] ?? "";
    return {
      title: tagText(match[1], "title"),
      url: attribute(link, "href") || tagText(match[1], "link"),
      summary: tagText(match[1], "summary") || tagText(match[1], "content"),
      published_at: tagText(match[1], "updated") || tagText(match[1], "published"),
    };
  });
  const sitemap = [...xml.matchAll(/<(?:[\w.-]+:)?url\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?url\s*>/gi)].map((match) => ({
    title: "", url: tagText(match[1], "loc"), summary: "", published_at: tagText(match[1], "lastmod"),
  }));
  return [...rss, ...atom, ...sitemap].filter((x) => x.url && /^https?:\/\//i.test(x.url));
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return Response.json({ error: "POST required" }, { status: 405, headers: cors });
  const authHeader = req.headers.get("Authorization") ?? "";
  const rawBody = await req.text();
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !serviceKey) return Response.json({ error: "Function secrets are not configured" }, { status: 500, headers: cors });
  const admin = createClient(url, serviceKey);
  const cronTimestamp = req.headers.get("x-kai-timestamp") ?? "";
  const cronSignature = req.headers.get("x-kai-signature") ?? "";
  let cronAuthorized = false;
  if (cronTimestamp && cronSignature) {
    const { data, error } = await admin.rpc("verify_kai_source_collector_signature", {
      p_timestamp: cronTimestamp, p_body: rawBody, p_signature: cronSignature,
    });
    cronAuthorized = !error && data === true;
  }
  if (!cronAuthorized) {
    const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user || user.app_metadata?.role !== "admin") {
      return Response.json({ error: "Admin access required" }, { status: 403, headers: cors });
    }
  }
  const { data: run, error: runError } = await admin.from("ingestion_runs").insert({
    pipeline_name: "source_collector", source_name: "configured_rss_and_sitemaps",
    status: "running", started_at: new Date().toISOString(), metadata: { trigger: cronAuthorized ? "scheduled_cron" : "admin_console" },
  }).select("id").single();
  if (runError || !run) return Response.json({ error: runError?.message ?? "Could not create run" }, { status: 500, headers: cors });
  const { data: sources, error: sourceError } = await admin.from("discovery_sources")
    .select("id,source_name,source_url,source_kind,collection_method,metadata")
    .eq("is_active", true).in("collection_method", ["rss", "sitemap", "api"]);
  if (sourceError) {
    await admin.from("ingestion_runs").update({ status: "failed", finished_at: new Date().toISOString(), error_count: 1, metadata: { error: sourceError.message } }).eq("id", run.id);
    return Response.json({ error: sourceError.message }, { status: 500, headers: cors });
  }
  let discovered = 0, duplicates = 0, errors = 0;
  const sourceResults = [];
  for (const source of sources ?? []) {
    try {
      const sourceUrl = new URL(source.source_url);
      if (sourceUrl.protocol !== "https:" || sourceUrl.hostname === "localhost" || sourceUrl.hostname.endsWith(".local") || /^127\.|^10\.|^192\.168\.|^169\.254\./.test(sourceUrl.hostname) || /^172\.(1[6-9]|2[0-9]|3[01])\./.test(sourceUrl.hostname)) throw new Error("Only public HTTPS source URLs are allowed");
      const response = await fetch(sourceUrl.toString(), { redirect: "manual", headers: { "User-Agent": "KoreaAIIntelligenceDiscovery/1.0 (+admin-approved-source)" }, signal: AbortSignal.timeout(12000) });
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location || new URL(location, sourceUrl).origin !== sourceUrl.origin) throw new Error("Cross-origin redirects are not allowed");
        throw new Error("Redirected source; update the registry to the canonical URL");
      }
      if (!response.ok) throw new Error("HTTP " + response.status);
      const xml = await response.text();
      if (xml.length > 4_000_000) throw new Error("Source document exceeds 4MB limit");
      const allEntries = parseFeed(xml);
      const sourceMetadata = (source.metadata ?? {}) as Record<string, unknown>;
      const includeKeywords = Array.isArray(sourceMetadata.include_keywords)
        ? sourceMetadata.include_keywords.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
        : [];
      const candidateKeywords = Array.isArray(sourceMetadata.candidate_keywords)
        ? sourceMetadata.candidate_keywords.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
        : [];
      const excludeKeywords = Array.isArray(sourceMetadata.exclude_keywords)
        ? sourceMetadata.exclude_keywords.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
        : [];
      const requireKoreanText = sourceMetadata.require_korean_text === true;
      const filteredEntries = allEntries.filter((entry) => {
        const text = `${entry.title} ${entry.summary} ${entry.url}`.toLowerCase();
        if (includeKeywords.length && !includeKeywords.some((keyword) => text.includes(keyword.toLowerCase()))) return false;
        if (candidateKeywords.length && !candidateKeywords.some((keyword) => text.includes(keyword.toLowerCase()))) return false;
        if (excludeKeywords.some((keyword) => text.includes(keyword.toLowerCase()))) return false;
        if (requireKoreanText && !/[가-힣]/.test(entry.title)) return false;
        return true;
      });
      const entries = filteredEntries.slice(0, 300);
      let inserted = 0, skipped = 0;
      for (const entry of entries) {
        const publisherDomain = hostOf(entry.url);
        if (!publisherDomain) { skipped++; continue; }
        const domain = ["news", "government_program"].includes(source.source_kind) ? null : publisherDomain;
        const title = (entry.title || new URL(entry.url).pathname.split("/").filter(Boolean).pop() || publisherDomain).slice(0, 240);
        const { data: existing } = await admin.from("discovered_candidates").select("id")
          .ilike("candidate_url", entry.url).limit(1);
        if (existing?.length) { skipped++; duplicates++; continue; }
        const { error: insertError } = await admin.from("discovered_candidates").insert({
          ingestion_run_id: run.id,
          candidate_type: inferType(title),
          candidate_name: title,
          candidate_url: entry.url,
          normalized_domain: domain,
          description: entry.summary.replace(/<[^>]*>/g, " ").slice(0, 1500) || null,
          raw_payload: { source_id: source.id, source_name: source.source_name, source_kind: source.source_kind, publisher_domain: publisherDomain, published_at: entry.published_at || null, discovery_only: true, keyword_filtered: includeKeywords.length > 0 || candidateKeywords.length > 0, press_release_lead: ["news", "government_program"].includes(source.source_kind) },
          review_status: "pending",
        });
        if (insertError?.code === "23505") { skipped++; duplicates++; } else if (insertError) { errors++; } else { inserted++; discovered++; }
      }
      await admin.from("discovery_sources").update({ last_checked_at: new Date().toISOString(), last_success_at: new Date().toISOString(), last_error: null }).eq("id", source.id);
      sourceResults.push({ source: source.source_name, inserted, skipped, scanned: allEntries.length, keyword_filtered: includeKeywords.length > 0 });
    } catch (e) {
      errors++;
      const message = e instanceof Error ? e.message : String(e);
      await admin.from("discovery_sources").update({ last_checked_at: new Date().toISOString(), last_error: message.slice(0, 500) }).eq("id", source.id);
      sourceResults.push({ source: source.source_name, error: message });
    }
  }
  await admin.from("ingestion_runs").update({
    status: errors ? "partial" : "succeeded",
    finished_at: new Date().toISOString(), discovered_count: discovered,
    processed_count: discovered + duplicates, duplicate_count: duplicates, error_count: errors,
    metadata: { trigger: cronAuthorized ? "scheduled_cron" : "admin_console", source_results: sourceResults, eligible_sources: sources?.length ?? 0 },
  }).eq("id", run.id);
  return Response.json({ run_id: run.id, eligible_sources: sources?.length ?? 0, discovered, duplicates, errors, sources: sourceResults }, { headers: cors });
});
