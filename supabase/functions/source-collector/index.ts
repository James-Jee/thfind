// Supabase Edge Function: source-collector
// Collects discovery leads only from explicitly configured RSS/Atom feeds and XML sitemaps.
// It does not crawl association member directories or arbitrary HTML pages.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-kai-timestamp, x-kai-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function xmlText(node: Element | null, selector: string) {
  return node?.querySelector(selector)?.textContent?.trim() ?? "";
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
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  if (!doc || doc.querySelector("parsererror")) return [];
  const rss = [...doc.querySelectorAll("channel > item")].map((node) => ({
    title: xmlText(node, "title"),
    url: xmlText(node, "link"),
    summary: xmlText(node, "description"),
    published_at: xmlText(node, "pubDate"),
  }));
  const atom = [...doc.querySelectorAll("feed > entry")].map((node) => ({
    title: xmlText(node, "title"),
    url: node.querySelector("link[rel='alternate']")?.getAttribute("href") ?? node.querySelector("link")?.getAttribute("href") ?? "",
    summary: xmlText(node, "summary") || xmlText(node, "content"),
    published_at: xmlText(node, "updated") || xmlText(node, "published"),
  }));
  const sitemap = [...doc.querySelectorAll("urlset > url")].map((node) => ({
    title: "", url: xmlText(node, "loc"), summary: "", published_at: xmlText(node, "lastmod"),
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
      const filteredEntries = includeKeywords.length
        ? allEntries.filter((entry) => includeKeywords.some((keyword) => `${entry.title} ${entry.summary} ${entry.url}`.toLowerCase().includes(keyword.toLowerCase())))
        : allEntries;
      const entries = filteredEntries.slice(0, 300);
      let inserted = 0, skipped = 0;
      for (const entry of entries) {
        const domain = hostOf(entry.url);
        if (!domain) { skipped++; continue; }
        const title = (entry.title || new URL(entry.url).pathname.split("/").filter(Boolean).pop() || domain).slice(0, 240);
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
          raw_payload: { source_id: source.id, source_name: source.source_name, source_kind: source.source_kind, published_at: entry.published_at || null, discovery_only: true, keyword_filtered: includeKeywords.length > 0 },
          review_status: "pending",
        });
        if (insertError) { errors++; } else { inserted++; discovered++; }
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
    metadata: { source_results: sourceResults, eligible_sources: sources?.length ?? 0 },
  }).eq("id", run.id);
  return Response.json({ run_id: run.id, eligible_sources: sources?.length ?? 0, discovered, duplicates, errors, sources: sourceResults }, { headers: cors });
});
