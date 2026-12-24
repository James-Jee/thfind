import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Database, FileCheck2, Landmark, Network } from "lucide-react";

const sources = [
  {
    name: "KOREA AI STARTUPS",
    organization: "한국인공지능협회",
    type: "기업 편람 · 스타트업",
    description: "국내 AI 기업의 기본정보와 제품, 기술을 소개하는 기업 편람 및 협회 발간 자료입니다.",
    url: "https://startups.koraia.org/about.html",
    use: "기업 후보 발굴, 제품·기술 관계 확인",
  },
  {
    name: "서울AI플랫폼",
    organization: "서울AI재단",
    type: "기업 디렉터리 · 산업 분류",
    description: "AI 기업을 에이전트, 언어·음성·영상, 플랫폼, 데이터·클라우드 인프라 등 분야별로 탐색할 수 있습니다.",
    url: "https://seoulai.saif.or.kr/hmpg/aico/aicoListPage.do",
    use: "기업 및 기술 분야 분류, 후보 교차 확인",
  },
  {
    name: "회원사 디렉터리",
    organization: "한국인공지능·소프트웨어산업협회",
    type: "회원사 · 기업 정보",
    description: "회원사 기본정보와 산업 내 활동을 확인할 수 있는 협회 디렉터리입니다. 모든 회원사가 AI 전문기업인 것은 아니므로 별도 검증이 필요합니다.",
    url: "https://www.sw.or.kr/site/sw/intro/memberList.do",
    use: "기업 실재 여부 및 기본정보 교차 확인",
  },
  {
    name: "AI 공급기업 검색",
    organization: "한국산업단지공단 K-Factory",
    type: "산업 AI · 공급기업",
    description: "제조·산업 현장에 적용되는 AI 및 디지털 전환 공급기업과 주요 제품 정보를 확인합니다.",
    url: "https://www.kicox.or.kr/kfactory/business/axSupplySearch.do",
    use: "산업별 AI 제품·솔루션 후보 발굴",
  },
  {
    name: "AI 창업기업 정책 자료",
    organization: "중소벤처기업부",
    type: "정부 발표 · 선정 기업",
    description: "AI 창업기업 지원사업, 선정 기업, 정책 발표 등 공공기관이 공개한 자료를 확인합니다.",
    url: "https://www.mss.go.kr/site/smba/ex/bbs/View.do?bcIdx=1058618&cbIdx=86&parentSeq=1058618",
    use: "공식 선정·지원 이력 및 기업 근거 확인",
  },
];

export default function SourcesPage() {
  return (
    <main className="min-h-screen bg-[#F7F7F5] text-[#171817]">
      <header className="border-b border-[#E7E7E3] bg-white">
        <div className="mx-auto flex h-[72px] max-w-[1200px] items-center justify-between px-6">
          <Link href="/" className="text-sm font-black tracking-[-.06em]">KAI<span className="text-neutral-400">.</span></Link>
          <Link href="/" className="text-xs text-neutral-500 hover:text-black"><ArrowLeft className="mr-2 inline" size={13}/> 메인으로</Link>
        </div>
      </header>
      <section className="mx-auto max-w-[1200px] px-6 pb-14 pt-16">
        <div className="mb-5 flex items-center gap-2 text-[10px] font-bold tracking-[.2em] text-neutral-400"><Database size={13}/> DATA TRANSPARENCY / SOURCES</div>
        <h1 className="max-w-3xl text-5xl font-semibold leading-[1.08] tracking-[-.065em] sm:text-6xl">데이터의 출처를<br/><span className="text-neutral-400">투명하게 공개합니다.</span></h1>
        <p className="mt-7 max-w-2xl text-sm leading-7 text-neutral-500">KAI는 국내 AI 산업 정보를 공식 기관과 공개 자료에서 탐색하고, 출처와 확인 근거를 기록해 데이터베이스를 구축합니다. 아래 기관은 초기 조사에 활용하는 공개 정보 출처이며, 등록된 모든 항목이 자동 수집되거나 검증 완료된 것은 아닙니다.</p>
      </section>
      <section className="mx-auto max-w-[1200px] px-6 pb-20">
        <div className="mb-5 flex items-center justify-between border-b border-[#DCDCD7] pb-4">
          <div className="text-[10px] font-bold tracking-[.18em] text-neutral-400">REFERENCE SOURCES</div>
          <div className="text-[10px] text-neutral-400">{sources.length} INITIAL SOURCES</div>
        </div>
        <div className="divide-y divide-[#E3E3DE] border-y border-[#E3E3DE]">
          {sources.map((source, index) => (
            <article key={source.name} className="grid gap-5 py-7 md:grid-cols-[72px_1fr_220px] md:items-start">
              <div className="text-xs tabular-nums text-neutral-400">0{index + 1}</div>
              <div>
                <div className="mb-2 text-[9px] font-bold tracking-[.16em] text-neutral-400">{source.type}</div>
                <h2 className="text-xl font-semibold tracking-[-.04em]">{source.name}</h2>
                <div className="mt-1 text-xs text-neutral-500">{source.organization}</div>
                <p className="mt-4 max-w-2xl text-xs leading-6 text-neutral-500">{source.description}</p>
                <div className="mt-4 flex items-center gap-2 text-[10px] text-neutral-400"><FileCheck2 size={12}/> 활용: {source.use}</div>
              </div>
              <a href={source.url} target="_blank" rel="noreferrer" className="w-fit border-b border-neutral-300 pb-1 text-xs font-semibold hover:border-black">원문 출처 확인 <ArrowUpRight className="ml-2 inline" size={13}/></a>
            </article>
          ))}
        </div>
        <div className="mt-12 grid gap-5 border border-[#E3E3DE] bg-white p-6 md:grid-cols-3">
          <div><Landmark size={17} className="mb-4 text-neutral-400"/><h3 className="text-sm font-semibold">출처 우선</h3><p className="mt-2 text-xs leading-6 text-neutral-500">기업 공식 사이트와 공공기관·협회 자료를 우선 확인합니다.</p></div>
          <div><FileCheck2 size={17} className="mb-4 text-neutral-400"/><h3 className="text-sm font-semibold">근거 분리</h3><p className="mt-2 text-xs leading-6 text-neutral-500">공식 확인, 독립 확인, 미확인 정보를 구분하고 확인일을 기록합니다.</p></div>
          <div><Network size={17} className="mb-4 text-neutral-400"/><h3 className="text-sm font-semibold">검수 후 공개</h3><p className="mt-2 text-xs leading-6 text-neutral-500">수집 후보는 중복·출처 검토와 관리자 승인을 거쳐 공개 데이터로 전환합니다.</p></div>
        </div>
        <p className="mt-6 text-[10px] leading-5 text-neutral-400">참고: 이 페이지는 조사에 활용하는 공개 출처 안내입니다. 기관의 공식 제휴 또는 데이터 제공 계약을 의미하지 않으며, 각 출처의 이용약관과 재배포 조건을 따릅니다.</p>
      </section>
    </main>
  );
}
