"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {useRouter} from "next/navigation";
import {ArrowUpRight,Building2,Database,Layers3,LogOut,ShieldCheck,Workflow} from "lucide-react";
import {supabase} from "@/lib/supabase";
export default function AdminHome(){
 const router=useRouter();const [email,setEmail]=useState("");const [checking,setChecking]=useState(true);const [stats,setStats]=useState({organizations:0,products:0,agents:0,candidates:0,sources:0});
 useEffect(()=>{let alive=true;async function init(){if(!supabase){setChecking(false);return;}const {data:{session}}=await supabase.auth.getSession();if(!session){router.replace("/admin/login");return;}if(session.user.app_metadata?.role!=="admin"){router.replace("/");return;}setEmail(session.user.email||"");const [o,p,a,c,s]=await Promise.all([
 supabase.from("organizations").select("id",{count:"exact",head:true}).eq("publication_status","published"),
 supabase.from("products").select("id",{count:"exact",head:true}).eq("publication_status","published"),
 supabase.from("agents").select("id",{count:"exact",head:true}).eq("publication_status","published"),
 supabase.from("discovered_candidates").select("id",{count:"exact",head:true}).eq("review_status","pending"),
 supabase.from("discovery_sources").select("id",{count:"exact",head:true}).eq("is_active",true)
 ]);if(!alive)return;setStats({organizations:o.count||0,products:p.count||0,agents:a.count||0,candidates:c.count||0,sources:s.count||0});setChecking(false);}init();return()=>{alive=false}},[router]);
 async function logout(){await supabase?.auth.signOut();router.replace("/admin/login");}
 if(checking)return <main className="min-h-screen bg-[#F7F7F5] p-10 text-center text-sm text-neutral-400">관리자 인증 및 운영 현황 확인 중...</main>;
 return <main className="min-h-screen bg-[#F7F7F5]"><header className="border-b border-[#E7E7E3] bg-white"><div className="mx-auto flex h-[68px] max-w-[1280px] items-center justify-between px-6"><Link href="/" className="text-sm font-black">KAI. <span className="ml-2 text-[10px] font-normal tracking-[.15em] text-neutral-400">OPERATIONS</span></Link><div className="flex items-center gap-4"><span className="hidden text-xs text-neutral-400 sm:block">{email}</span><button onClick={logout} className="text-xs text-neutral-500"><LogOut className="mr-1 inline" size={13}/> 로그아웃</button></div></div></header>
 <div className="mx-auto max-w-[1280px] px-6 py-12"><div className="text-[10px] font-bold tracking-[.2em] text-neutral-400">KOREA AI INTELLIGENCE / BACK OFFICE</div><h1 className="mt-3 text-4xl font-semibold tracking-[-.06em]">운영 대시보드</h1><p className="mt-3 text-sm text-neutral-500">데이터 등록부터 검증과 공개까지 KAI 운영 기능을 관리합니다.</p>
 <div className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{[{label:"공개 기업",value:stats.organizations},{label:"공개 제품",value:stats.products},{label:"공개 에이전트",value:stats.agents},{label:"검수 대기",value:stats.candidates},{label:"활성 출처",value:stats.sources}].map(x=><div key={x.label} className="border border-[#E7E7E3] bg-white p-5"><div className="text-[10px] text-neutral-400">{x.label}</div><div className="mt-3 text-3xl font-semibold tabular-nums">{x.value.toLocaleString("ko-KR")}</div></div>)}</div>
 <div className="mt-10 grid gap-4 md:grid-cols-2"><AdminLink href="/admin/companies" icon={<Building2 size={20}/>} title="기업 데이터 관리" desc="기업 프로필 등록, 공식 출처 검증, 공개·보관 상태 관리" number="01"/><AdminLink href="/admin/products" icon={<Layers3 size={20}/>} title="제품·에이전트 관리" desc="제품 정보 편집, 공식 근거 검증, 제품과 에이전트 공개" number="02"/><AdminLink href="/admin/discovery" icon={<Database size={20}/>} title="후보 발굴 및 출처 관리" desc="후보 검수, 중복 확인, 수집 출처 및 자동 수집 실행" number="02"/><AdminLink href="/products" icon={<Layers3 size={20}/>} title="공개 데이터 확인" desc="외부에 공개된 기업·제품·에이전트 프로필 확인" number="03"/><AdminLink href="/sources" icon={<ShieldCheck size={20}/>} title="출처 및 방법론" desc="공개 데이터 출처, 수집 범위와 검증 원칙 확인" number="04"/></div>
 <div className="mt-10 flex items-start gap-3 border border-[#E7E7E3] bg-white p-5 text-xs leading-6 text-neutral-500"><Workflow className="mt-1 shrink-0" size={17}/><p><strong className="text-black">운영 원칙</strong><br/>후보 등록과 조사 승인은 공개 게시를 의미하지 않습니다. 공식 근거 확인, 검증 상태 기록, 별도 공개 처리를 거친 데이터만 외부 목록과 검색에 노출합니다.</p></div>
 </div></main>;
}
function AdminLink({href,icon,title,desc,number}:{href:string;icon:React.ReactNode;title:string;desc:string;number:string}){return <Link href={href} className="group border border-[#E7E7E3] bg-white p-6 hover:border-neutral-400"><div className="flex items-center justify-between"><span className="text-[10px] tracking-[.15em] text-neutral-400">{number} / MODULE</span><span className="text-neutral-300 group-hover:text-black">{icon}</span></div><h2 className="mt-8 text-xl font-semibold">{title}<ArrowUpRight className="ml-2 inline" size={15}/></h2><p className="mt-2 text-xs leading-5 text-neutral-500">{desc}</p></Link>}
