"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, CheckCircle2, ExternalLink, Plus, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Organization = {
  id: string; name: string; name_ko: string | null; slug: string;
  organization_type: string; website_url: string | null; description: string | null;
  headquarters: string | null; publication_status: string; verification_status: string;
  data_confidence: number | null; products: { id: string }[];
};
const types = [{value:"company",label:"기업"},{value:"startup",label:"스타트업"},{value:"research_org",label:"연구기관"},{value:"public_org",label:"공공기관"},{value:"other",label:"기타"}];

export default function OrganizationAdminPage() {
  const router = useRouter();
  const [items,setItems] = useState<Organization[]>([]);
  const [authorized,setAuthorized] = useState(false);
  const [checking,setChecking] = useState(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [name,setName] = useState("");
  const [nameKo,setNameKo] = useState("");
  const [website,setWebsite] = useState("");
  const [type,setType] = useState("company");
  const [description,setDescription] = useState("");
  const [headquarters,setHeadquarters] = useState("");
  const [filter,setFilter] = useState("all");
  const [editId,setEditId] = useState("");
  const [editName,setEditName] = useState("");
  const [editNameKo,setEditNameKo] = useState("");
  const [editDescription,setEditDescription] = useState("");
  const [editHeadquarters,setEditHeadquarters] = useState("");
  const [editType,setEditType] = useState("company");

  const load = useCallback(async () => {
    if (!supabase) return;
    setBusy(true);
    const {data,error} = await supabase.functions.invoke("manage-organizations",{method:"GET"});
    if(error || data?.error) setError(error?.message || data.error);
    else setItems((data?.organizations || []) as Organization[]);
    setBusy(false);
  },[]);

  useEffect(() => {
    let alive = true;
    async function init() {
      if (!supabase) { setError("Supabase 연결이 필요합니다."); setChecking(false); return; }
      const {data:{session}} = await supabase.auth.getSession();
      if (!alive) return;
      if (!session) { router.replace("/admin/login"); return; }
      if (session.user.app_metadata?.role !== "admin") {
        setError("관리자 권한이 없습니다."); setChecking(false); return;
      }
      setAuthorized(true); setChecking(false); await load();
    }
    init();
    const {data:{subscription}} = supabase?.auth.onAuthStateChange((_event,session)=>{if(!session)router.replace("/admin/login");}) || {data:{subscription:null}};
    return () => { alive=false; subscription?.unsubscribe(); };
  },[load,router]);

  async function create(e:React.FormEvent) {
    e.preventDefault(); if(!supabase) return;
    setBusy(true); setError(""); setNotice("");
    const {data,error} = await supabase.functions.invoke("manage-organizations",{
      body:{name:name.trim(),name_ko:nameKo.trim()||null,website_url:website.trim(),organization_type:type,description:description.trim()||null,headquarters:headquarters.trim()||null}
    });
    setBusy(false);
    if(error || data?.error){setError(error?.message||data.error);return;}
    setName("");setNameKo("");setWebsite("");setDescription("");setHeadquarters("");
    setNotice("기업 초안과 공식 웹사이트 근거 자료를 등록했습니다. 검증 후 공개할 수 있습니다.");
    await load();
  }

  function beginEdit(x:Organization) { setEditId(x.id); setEditName(x.name); setEditNameKo(x.name_ko||""); setEditDescription(x.description||""); setEditHeadquarters(x.headquarters||""); setEditType(x.organization_type); }

  async function saveEdit(e:React.FormEvent) { e.preventDefault(); if(!supabase||!editId)return; setBusy(true);setError(""); const {data,error}=await supabase.functions.invoke("manage-organizations",{method:"PATCH",body:{id:editId,action:"update",name:editName,name_ko:editNameKo,description:editDescription,headquarters:editHeadquarters,organization_type:editType}}); setBusy(false); if(error||data?.error){setError(error?.message||data.error);return;} setNotice("기업 프로필을 수정했습니다.");setEditId("");await load(); }

  async function action(id:string, actionName:"verify"|"publish"|"archive") {
    if(!supabase) return;
    setBusy(true);setError("");setNotice("");
    const {data,error}=await supabase.functions.invoke("manage-organizations",{method:"PATCH",body:{id,action:actionName}});
    setBusy(false);
    if(error||data?.error){setError(error?.message||data.error);return;}
    setNotice(actionName==="verify"?"공식 웹사이트의 기업 신원 확인을 기록했습니다.":actionName==="publish"?"기업 프로필을 공개했습니다.":"기업 프로필을 보관 처리했습니다.");
    await load();
  }

  const visible=items.filter(x=>filter==="all"||x.publication_status===filter);
  if(checking)return <main className="min-h-screen bg-[#F7F7F5] p-10 text-center text-sm text-neutral-400">관리자 권한 확인 중...</main>;
  if(!authorized)return <main className="min-h-screen bg-[#F7F7F5] px-6 py-24"><div className="mx-auto max-w-lg border border-[#E7E7E3] bg-white p-8"><ShieldAlert size={24}/><h1 className="mt-4 text-xl font-semibold">관리자 접근이 제한되었습니다.</h1><p className="mt-3 text-sm text-neutral-500">{error}</p><Link href="/admin/login" className="mt-6 inline-block text-xs underline">관리자 로그인</Link></div></main>;

  return <main className="min-h-screen bg-[#F7F7F5]">
    <header className="border-b border-[#E7E7E3] bg-white"><div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between px-6"><Link href="/" className="text-sm font-black">KAI. <span className="ml-2 text-[10px] font-normal tracking-[.15em] text-neutral-400">ADMIN / ORGANIZATIONS</span></Link><Link href="/admin/discovery" className="text-xs text-neutral-500"><ArrowLeft className="mr-2 inline" size={13}/> Discovery</Link></div></header>
    <div className="mx-auto max-w-[1440px] px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><div className="text-[10px] font-bold tracking-[.2em] text-neutral-400">ENTITY MANAGEMENT / 02</div><h1 className="mt-3 text-4xl font-semibold tracking-[-.06em]">기업 데이터 관리</h1><p className="mt-3 text-sm text-neutral-500">기업 프로필 초안, 공식 출처 검증, 공개 상태를 관리합니다.</p></div><button onClick={load} disabled={busy} className="border border-[#E7E7E3] bg-white px-4 py-3 text-xs"><RefreshCw className="mr-2 inline" size={13}/> 새로고침</button></div>
      {notice&&<div className="mt-6 border border-neutral-200 bg-white p-4 text-xs"><CheckCircle2 className="mr-2 inline" size={14}/>{notice}</div>}
      {error&&<div className="mt-6 border border-red-200 bg-white p-4 text-xs text-red-700">{error}</div>}
      <div className="mt-8 grid gap-3 sm:grid-cols-3"><Metric label="전체 기업" value={items.length}/><Metric label="공개" value={items.filter(x=>x.publication_status==="published").length}/><Metric label="검수 초안" value={items.filter(x=>x.publication_status==="draft"||x.publication_status==="in_review").length}/></div>
      <div className="mt-10 grid gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section><div className="flex flex-wrap items-center justify-between gap-4"><h2 className="text-xl font-semibold">기업 레지스트리</h2><select value={filter} onChange={e=>setFilter(e.target.value)} className="border border-[#E7E7E3] bg-white px-3 py-2 text-xs"><option value="all">전체 상태</option><option value="draft">초안</option><option value="in_review">검토 중</option><option value="published">공개</option><option value="archived">보관</option></select></div>
          <div className="mt-4 space-y-3">{visible.length===0?<div className="border border-[#E7E7E3] bg-white p-12 text-center text-sm text-neutral-400">등록된 기업이 없습니다.</div>:visible.map(x=><article key={x.id} className="border border-[#E7E7E3] bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div className="flex gap-3"><div className="flex h-11 w-11 items-center justify-center border border-[#E7E7E3]"><Building2 size={17}/></div><div><h3 className="font-semibold">{x.name_ko||x.name}</h3>{x.name_ko&&<p className="mt-1 text-[10px] text-neutral-400">{x.name}</p>}<p className="mt-2 text-[10px] text-neutral-400">{x.organization_type.toUpperCase()} · {x.products?.length||0} PRODUCTS</p></div></div><div className="text-right"><div className="text-[10px] font-semibold">{x.publication_status.toUpperCase()}</div><div className="mt-1 text-[10px] text-neutral-400">{x.verification_status}</div></div></div>
            {x.description&&<p className="mt-4 text-xs leading-6 text-neutral-500">{x.description}</p>}
            {x.website_url&&<a href={x.website_url} target="_blank" rel="noreferrer" className="mt-3 inline-block break-all text-[10px] text-neutral-500 underline">{x.website_url} <ExternalLink className="ml-1 inline" size={10}/></a>}
            {editId===x.id&&<form onSubmit={saveEdit} className="mt-4 grid gap-3 border-t border-[#F0F0ED] pt-4"><Field label="기업명"><input required value={editName} onChange={e=>setEditName(e.target.value)} className="admin-input"/></Field><Field label="한글명"><input value={editNameKo} onChange={e=>setEditNameKo(e.target.value)} className="admin-input"/></Field><Field label="조직 유형"><select value={editType} onChange={e=>setEditType(e.target.value)} className="admin-input">{types.map(t=><option key={t.value} value={t.value}>{t.label}</option>)}</select></Field><Field label="소재지"><input value={editHeadquarters} onChange={e=>setEditHeadquarters(e.target.value)} className="admin-input"/></Field><Field label="설명"><textarea rows={3} value={editDescription} onChange={e=>setEditDescription(e.target.value)} className="admin-input"/></Field><div className="flex gap-2"><button disabled={busy} className="bg-black px-3 py-2 text-[10px] text-white">변경 저장</button><button type="button" onClick={()=>setEditId("")} className="border border-[#E7E7E3] px-3 py-2 text-[10px]">취소</button></div></form>}
            <div className="mt-4 flex flex-wrap gap-2 border-t border-[#F0F0ED] pt-4">
              <button disabled={busy} onClick={()=>beginEdit(x)} className="border border-[#E7E7E3] px-3 py-2 text-[10px]">정보 수정</button>
              {x.verification_status==="unverified"&&<button disabled={busy} onClick={()=>action(x.id,"verify")} className="border border-[#E7E7E3] px-3 py-2 text-[10px]"><ShieldCheck className="mr-1 inline" size={12}/> 공식 확인 완료</button>}
              {x.publication_status!=="published"&&x.verification_status!=="unverified"&&<button disabled={busy} onClick={()=>action(x.id,"publish")} className="bg-black px-3 py-2 text-[10px] text-white">공개 게시</button>}
              {x.publication_status!=="archived"&&<button disabled={busy} onClick={()=>action(x.id,"archive")} className="border border-[#E7E7E3] px-3 py-2 text-[10px]">보관</button>}
              {x.publication_status==="published"&&<Link href={"/companies/"+x.slug} className="border border-[#E7E7E3] px-3 py-2 text-[10px]">공개 프로필 보기</Link> }
            </div>
          </article>)}</div>
        </section>
        <aside className="h-fit border border-[#E7E7E3] bg-white p-6"><div className="flex items-center gap-2"><Plus size={15}/><h2 className="text-sm font-semibold">기업 직접 등록</h2></div><p className="mt-2 text-xs leading-5 text-neutral-400">공식 웹사이트 주소를 근거로 기업 초안을 만듭니다. 등록 즉시 공개되지 않습니다.</p>
          <form onSubmit={create} className="mt-5 space-y-3"><Field label="기업명 (필수)"><input required minLength={2} maxLength={160} value={name} onChange={e=>setName(e.target.value)} className="admin-input" placeholder="예: 업스테이지"/></Field><Field label="한글명 (선택)"><input value={nameKo} onChange={e=>setNameKo(e.target.value)} className="admin-input" placeholder="한글 표기"/></Field><Field label="공식 웹사이트 HTTPS URL"><input required type="url" value={website} onChange={e=>setWebsite(e.target.value)} className="admin-input" placeholder="https://company.kr"/></Field><Field label="조직 유형"><select value={type} onChange={e=>setType(e.target.value)} className="admin-input">{types.map(t=><option key={t.value} value={t.value}>{t.label}</option>)}</select></Field><Field label="본사 / 소재지"><input value={headquarters} onChange={e=>setHeadquarters(e.target.value)} className="admin-input" placeholder="서울특별시"/></Field><Field label="기업 설명"><textarea rows={4} value={description} onChange={e=>setDescription(e.target.value)} className="admin-input" placeholder="확인된 사실 중심으로 작성"/></Field><button disabled={busy} className="w-full bg-black px-4 py-3 text-xs font-semibold text-white disabled:opacity-50">{busy?"처리 중...":"기업 초안 등록"}</button></form>
        </aside>
      </div>
      <p className="mt-10 border-t border-[#E7E7E3] pt-5 text-[10px] leading-5 text-neutral-400">공개 절차: 기업 등록 → 공식 사이트 근거 확인 → 관리자 검증 기록 → 공개. 초안은 공개 검색과 공개 기업 목록에 노출되지 않습니다.</p>
    </div>
  </main>;
}
function Metric({label,value}:{label:string;value:number}){return <div className="border border-[#E7E7E3] bg-white p-5"><div className="text-[10px] font-bold tracking-[.15em] text-neutral-400">{label}</div><div className="mt-3 text-3xl font-semibold tabular-nums">{value.toLocaleString("ko-KR")}</div></div>}
function Field({label,children}:{label:string;children:React.ReactNode}){return <label className="block"><span className="mb-1.5 block text-[10px] font-semibold text-neutral-500">{label}</span>{children}</label>}
