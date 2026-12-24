# Korea AI Intelligence

대한민국 AI 기업·제품·에이전트 데이터 인텔리전스 플랫폼.

## 프로젝트 원칙
- OFFSCALE와 완전히 독립된 신규 서비스입니다.
- Supabase 프로젝트: `admqkkuicciwkgiuhoad` (Seoul)
- Next.js App Router + TypeScript + Tailwind CSS
- 공개 화면은 게시 승인된 데이터만 조회합니다.
- 수집 후보·검증 메모 등 내부 운영 데이터는 서버 측 관리자 권한으로만 접근합니다.

## 시작하기
```bash
npm install
cp .env.example .env.local
npm run dev
```

`.env.local`에 Supabase URL과 publishable key를 설정하세요.

## 현재 범위
- 플랫폼 홈 / AI 제품 탐색 / 기업·에이전트 데이터베이스의 UI 기반
- 공개 제품 검색 및 카테고리 필터 연결
- 상세 프로필은 제품 slug 기반 라우트로 확장
- 데이터 수집·검수 워크플로는 후속 단계에서 별도 관리자 권한으로 연결

## 환경변수
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Supabase publishable key도 호환)
