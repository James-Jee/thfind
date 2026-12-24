"use client";
import Link from "next/link";
import {useEffect,useMemo,useState} from "react";
import {ArrowLeft,ArrowUpRight,Building2,Bot,Search,Boxes} from "lucide-react";
import {supabase} from "@/lib/supabase";

type Product={id:string;name:string;name_ko:string|null;slug:string;description:string|null;tagline:string|null;product_type:string};
type Company={id:string;name:string;name_ko:string|null;slug:string;description:string|null};
type Agent={id:string;name:string;name_ko:string|null;slug:string;description:string|null;autonomy_level:string};
type Investor={id:string;name:string;name_ko:string|null;slug:string;description:string|null;investor_type:string};
type Result={kind:"product"|"company"|"agent";id:string;name:string;subtitle:string;description:string|null;href:string;meta:string};

export default function SearchPage(){
 const [query,setQuery]=useState("");const [products,setProducts]=useState<Product[]>([]);const [companies,setCompanies]=useState<Company[]>([]);const [agents,setAgents]=useState<Agent[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState("");
 useEffect(()=>{let active=true;async function load(){if(!supabase){setError("검색 데이터베이스 연결을 확인해 주세요.");setLoading(false);return;}
 const [p,c,a]=await Promise.all([
  supabase.from("products").select("id,name,name_ko,slug,description,tagline,product_type").eq("publication_status","published").limit(500),
  supabase.from("organizations").select("id,name,name_ko,slug,description").eq("publication_status","published").limit(500),
  supabase.from("agents").select("id,name,name_ko,slug,description,autonomy_level").eq("publication_status","published").limit(500),
  supabase.from("investors").select("id,name,name_ko,slug,description,investor_type").eq("publication_status","published").limit(500)
 ]);
 if(!active)return;if(p.error||c.error||a.error||i.error)setError([p.error?.message,c.error?.message,a.error?.message,i.error?.message].filter(Boolean).join(" · "));
 setProducts((p.data||[]) as Product[]);setCompanies((c.data||[]) as Company[]);setAgents((a.data||[]) as Agent[]);setLoading(false);
 }load();return()=>{active=false}},[]);
 const results=useMemo<Result[]>(()=>{const q=query.trim().toLocaleLowerCase("ko-KR");if(!q)return[];const match=(...v:(string|null|undefined)[])=>v.filter(Boolean).join(" ").toLocaleLowerCase("ko-KR").includes(q);
 return [
 ...products.filter(x=>match(x.name,x.name_ko,x.tagline,x.description)).map(x=>({kind:"product" as const,id:x.id,name:x.name_ko||x.name,subtitle:x.name_ko?x.name:"AI 제품 데이터",description:x.tagline||x.description,href:"/products/"+x.slug,meta:x.product_type.replaceAll("_"," ").toUpperCase()})),
 ...companies.filter(x=>match(x.name,x.name_ko,x.description)).map(x=>({kind:"company" as const,id:x.id,name:x.name_ko||x.name,subtitle:x.name_ko?x.name:"기업 데이터",description:x.description,href:"/companies/"+x.slug,meta:"COMPANY"})),
 ...agents.filter(x=>match(x.name,x.name_ko,x.description)).map(x=>({kind:"agent" as const,id:x.id,name:x.name_ko||x.name,subtitle:x.name_ko?x.name:"AI 에이전트",description:x.description,href:"/agents/"+x.slug,meta:"AI AGENT · "+x.autonomy_level.toUpperCase()})),
 ...investors.filter(x=>match(x.name,x.name_ko,x.description)).map(x=>({kind:"investor" as const,id:x.id,name:x.name_ko||x.name,subtitle:x.name_ko?x.name:"투자사",description:x.description,href:"/investors/"+x.slug,meta:"INVESTOR · "+x.investor_type.replaceAll("_"," ").toUpperCase()}))
 ].slice(0,100)},[query,products,companies,agents,investors]);
 const Icon=({kind}:{kind:Result["kind"]})=>kind==="company"?<Building2 size={17}/>:kind==="agent"?<Bot size={17}/>:<Boxes size={17}/>;
 return <main className="min-h-screen bg-[#F7F7F5]"><header className="border-b border-[#E7E7E3] bg-white"><div className="mx-auto flex h-[72px] max-w-[1200px] items-center justify-between px-6"><Link href="/" className="text-sm font-black">KAI.</Link><Link href="/" className="text-xs text-neutral-500"><ArrowLeft className="mr-2 inline" size={13}/> 홈으로</Link></div></header><section className="mx-auto max-w-[1000px] px-6 py-16"><div className="text-[10px] font-bold tracking-[.18em] text-neutral-400">INTELLIGENCE SEARCH / ALL DATABASE</div><h1 className="mt-4 text-5xl font-semibold tracking-[-.07em]">통합 검색</h1><p className="mt-4 text-sm text-neutral-500">기업, AI 제품, 모델·API, AI 에이전트와 투자사를 한 번에 검색합니다.</p><div className="mt-9 flex items-center gap-3 border border-[#E7E7E3] bg-white px-5 py-4"><Search size={18} className="text-neutral-400"/><input autoFocus value={query} onChange={e=>setQuery(e.target.value)} placeholder="검색어를 입력하세요. 예: 업스테이지, 코딩 에이전트" className="w-full bg-transparent text-sm outline-none"/></div><div className="mt-4 flex justify-between text-[10px] text-neutral-400"><span>공개 승인된 데이터만 검색합니다.</span><span>{loading?"데이터 연결 중":query.trim()?results.length+"개 결과":"기업 · 제품 · 에이전트 · 투자사"}</span></div>{error&&<p className="mt-5 border border-red-200 bg-white p-4 text-xs text-red-700">{error}</p>}{loading?<p className="py-20 text-center text-sm text-neutral-400">검색 인덱스를 준비하고 있습니다.</p>:query.trim()?results.length===0?<p className="py-24 text-center text-sm text-neutral-400">일치하는 공개 데이터가 없습니다.</p>:<div className="mt-7 divide-y divide-[#E7E7E3] border-y border-[#E7E7E3] bg-white">{results.map(x=><Link key={x.kind+x.id} href={x.href} className="group flex items-start gap-4 px-5 py-5 hover:bg-[#FCFCFB]"><div className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#E7E7E3] text-neutral-500"><Icon kind={x.kind}/></div><div className="min-w-0 flex-1"><div className="text-[9px] font-bold tracking-[.14em] text-neutral-400">{x.meta}</div><h2 className="mt-1 text-base font-semibold">{x.name}</h2><p className="mt-1 text-[11px] text-neutral-400">{x.subtitle}</p>{x.description&&<p className="mt-2 line-clamp-2 text-xs leading-5 text-neutral-500">{x.description}</p>}</div><ArrowUpRight size={16} className="mt-1 text-neutral-300 transition group-hover:text-black"/></Link>)}</div>:<div className="mt-8 grid gap-3 sm:grid-cols-3">{[{title:"AI 제품",desc:"제품·모델·개발 플랫폼",href:"/products"},{title:"기업 데이터",desc:"국내 AI 기업과 연구 조직",href:"/companies"},{title:"AI 에이전트",desc:"자율 실행 및 도구 활용 역량",href:"/agents"}].map(x=><Link key={x.href} href={x.href} className="border border-[#E7E7E3] bg-white p-6 hover:border-neutral-400"><div className="text-lg font-semibold">{x.title}<ArrowUpRight className="ml-2 inline" size={14}/></div><p className="mt-2 text-xs text-neutral-400">{x.desc}</p></Link>)}</div>}</section></main>;
}
