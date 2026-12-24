"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowUpRight, Search, SlidersHorizontal } from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

type Product = {
  id: string; name: string; name_ko: string | null; slug: string; tagline: string | null;
  description: string | null; official_url: string | null; logo_url: string | null;
  product_type: string; pricing_type: string; domestic_classification: string;
};

const labels: Record<string,string> = {
  ai_product: "AI PRODUCT", ai_agent: "AI AGENT", model_api: "MODEL / API", developer_platform: "DEVELOPER PLATFORM",
};

export default function ProductsPage() {
  const [items, setItems] = useState<Product[]>([]);
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    async function load() {
      if (!supabase) { setLoading(false); setError("Supabase 환경변수를 설정하면 게시된 제품 데이터가 표시됩니다."); return; }
      const { data, error: queryError } = await supabase.from("products")
        .select("id,name,name_ko,slug,tagline,description,official_url,logo_url,product_type,pricing_type,domestic_classification")
        .eq("publication_status", "published").order("updated_at", { ascending: false }).limit(300);
      if (!alive) return;
      if (queryError) setError(queryError.message);
      else setItems((data ?? []) as Product[]);
      setLoading(false);
    }
    load();
    return () => { alive = false; };
  }, []);

  const filtered = useMemo(() => items.filter(item => {
    const text = [item.name, item.name_ko, item.tagline, item.description].filter(Boolean).join(" ").toLowerCase();
    return (type === "all" || item.product_type === type) && text.includes(query.toLowerCase());
  }), [items, query, type]);

  return <main className="min-h-screen bg-[#F7F7F5]">
    <header className="border-b border-[#E7E7E3]"><div className="mx-auto flex h-[72px] max-w-[1280px] items-center justify-between px-6">
      <Link href="/" className="text-sm font-black tracking-[-.06em]">KAI<span className="text-neutral-400">.</span></Link>
      <Link href="/" className="text-[11px] text-neutral-500 hover:text-black"><ArrowLeft className="mr-2 inline" size={13}/> 홈으로</Link>
    </div></header>
    <section className="mx-auto max-w-[1280px] px-6 pb-20 pt-16">
      <div className="text-[10px] font-bold tracking-[.2em] text-neutral-400">DATABASE / DISCOVER</div>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-6"><div><h1 className="text-5xl font-semibold tracking-[-.07em]">AI Products</h1><p className="mt-3 text-sm text-neutral-500">검증된 국내 AI 제품과 기술을 탐색합니다.</p></div><div className="text-xs text-neutral-400">{items.length} PUBLISHED RECORDS</div></div>
      <div className="mt-10 flex flex-col gap-3 border-y border-[#E7E7E3] py-5 md:flex-row">
        <div className="flex flex-1 items-center gap-3 border border-[#E7E7E3] bg-white px-4 py-3"><Search size={16} className="text-neutral-400"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="제품명, 기능, 설명 검색" className="w-full bg-transparent text-sm outline-none placeholder:text-neutral-400"/></div>
        <div className="flex items-center gap-2 text-xs text-neutral-400"><SlidersHorizontal size={14}/><select value={type} onChange={e=>setType(e.target.value)} className="border border-[#E7E7E3] bg-white px-4 py-3 text-xs text-neutral-700 outline-none"><option value="all">전체 유형</option><option value="ai_product">AI 제품</option><option value="ai_agent">AI 에이전트</option><option value="model_api">모델 / API</option><option value="developer_platform">개발 플랫폼</option></select></div>
      </div>
      {loading ? <div className="py-20 text-center text-sm text-neutral-400">데이터를 불러오는 중입니다...</div> :
       error ? <div className="my-8 border border-[#E7E7E3] bg-white p-6 text-sm text-neutral-500">{error}</div> :
       filtered.length === 0 ? <div className="py-24 text-center"><div className="text-lg font-semibold">표시할 제품 데이터가 없습니다.</div><p className="mt-2 text-sm text-neutral-400">제품 데이터가 검수 및 게시되면 이곳에 표시됩니다.</p></div> :
       <div className="mt-6 grid gap-px border border-[#E7E7E3] bg-[#E7E7E3] md:grid-cols-2 lg:grid-cols-3">{filtered.map(item=><article key={item.id} className="group bg-white p-6 transition hover:bg-[#FCFCFB]"><div className="flex items-start justify-between"><div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#E7E7E3] text-xs font-bold">{(item.name_ko || item.name).slice(0,2)}</div><span className="text-[9px] tracking-[.12em] text-neutral-400">{labels[item.product_type] ?? item.product_type}</span></div><h2 className="mt-8 text-lg font-semibold tracking-[-.04em]">{item.name_ko || item.name}</h2><p className="mt-2 min-h-10 text-xs leading-5 text-neutral-500">{item.tagline || item.description || "제품 설명이 준비 중입니다."}</p><div className="mt-6 flex items-center justify-between border-t border-[#E7E7E3] pt-4 text-[10px] text-neutral-400"><span>{item.domestic_classification.replaceAll("_"," ").toUpperCase()}</span>{item.official_url ? <a href={item.official_url} target="_blank" rel="noreferrer" className="font-semibold text-black">공식 사이트 <ArrowUpRight className="ml-1 inline" size={12}/></a> : <span>PROFILE PENDING</span>}</div></article>)}</div>}
    </section>
  </main>;
}
