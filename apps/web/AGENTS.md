# `apps/web` 에이전트 규칙

상세한 근거와 예시는 [프론트엔드 개발 가이드](../../docs/engineering/frontend-guidelines.md)를 따른다.

## 구조

- `app/`: Next.js App Router의 라우트·레이아웃·API Route. 라우팅 조합과 서버 경계를 둔다.
- `src/widgets/`: 여러 기능이나 화면을 조합하는 화면 단위 블록.
- `src/features/`: 사용자의 목적을 완성하는 상호작용·유스케이스.
- `src/entities/`: 도메인 모델, 도메인 규칙, 도메인 API.
- `src/shared/`: 특정 도메인에 종속되지 않는 UI·유틸리티.
- `lib/`: Next.js 서버 인프라와 외부 연동. 비밀값·서버 전용 코드는 이 경계를 지킨다.

의존성은 기본적으로 `app → widgets → features → entities → shared` 방향으로 흐른다. 하위 계층이 상위 계층을 import하지 않게 한다. 단, 기존 코드의 점진적 이행을 위해 새 파일부터 적용한다.

## 구현 규칙

- App Router에서는 Server Component를 기본으로 둔다. 브라우저 상태·이벤트·브라우저 API가 필요한 가장 작은 잎 컴포넌트에만 `"use client"`를 붙인다.
- 서로 의존하지 않는 비동기 작업은 `Promise.all`로 시작하고, 조건에 필요 없는 데이터는 먼저 반환한다. 순차 `await`로 요청 waterfall을 만들지 않는다.
- 큰 라이브러리와 무거운 Client Component는 실제 사용 시점에 동적 import한다. barrel export와 사용하지 않는 전체 모듈 import를 새 코드에서 만들지 않는다.
- 서버에서 가져온 데이터는 Client Component가 사용하는 필드만 props로 넘긴다. 인증·권한·비밀값 검증은 서버 경계에서 한다.
- 상태로부터 다시 계산할 수 있는 값은 `useEffect`와 별도 state로 복제하지 않는다. `useMemo`, `useCallback`, `memo`는 측정되거나 명확한 비용이 있을 때만 쓴다.
- URL로 공유·복원되어야 하는 화면 상태는 가능한 경우 query string과 링크로 표현한다.
- 입력 검증, 접근성, 오류 처리, 데이터 손실 방지 같은 안전장치는 성능 단순화보다 우선한다.
- 화면 문구는 아래 「화면 문구」를 따른다. 색·타이포·radius·shadow는 기존 디자인 토큰을 재사용한다.

## 디자인 토큰 (Wanted, 옛 화면)

`app/styles/design-system.css`의 시맨틱 토큰과 `w-*` 타입 스케일이 옛 화면의 색·글자 원본이다. raw 색, 임의 글자 크기, 단계 밖 둥글기, 인라인 `boxShadow`는 lint가 막고, 둥글기·그림자를 표면 역할에 맞게 골랐는지는 루트 `CODING_STANDARDS.md` 3절이 정한다.

- 색은 `--w-*` 토큰으로 쓴다. 맞는 토큰이 없으면 시맨틱 토큰을 새로 만든다(`-soft` 틴트, `green-700` 같은 숫자 단계는 읽는 글자용, `--w-focus-ring`, `--w-brand-facebook`).
- 글자는 `w-h1`~`w-h4`, `w-body`, `w-label`, `w-caption`, `w-overline` 클래스로 쓴다.
- 섹션 인트로, 인사, 빈 상태, 온보딩 헤드라인은 `w-display-editorial`(36px/400)로 700 제목과 400 본문 사이에 쉼을 만든다. 강조해서 외치는 자리는 `w-display-2`나 `w-h1`을 쓴다.
- 옮기기는 점진적이다. 만지는 코드의 raw 값만 바꾼다.

## 새 UI 부품 (shadcn/ui) — [`docs/planning/DesignSystem-adflow.md`](../../docs/planning/DesignSystem-adflow.md)

리브랜딩한 새 디자인 시스템은 shadcn/ui 위에 짓는다. 옛 Wanted 토큰과 함께 있다가 화면을 옮길 때 바꾼다.

- 부품 추가는 `pnpm dlx shadcn@latest add <이름>` → `src/shared/ui/kit/`(소문자 파일). `src/shared/ui/*.tsx`(대문자)는 기존 Wanted 부품이다.
- 추가한 직후 피그마 Components 페이지와 맞춘다. 모서리: 태그 `rounded`(4), 버튼·입력 `rounded-lg`(8), 카드 `rounded-xl`(12), 창 `rounded-2xl`(16). shadcn 기본 `rounded-md`는 바꾼다. 그림자는 떠 있는 층에만 쓴다. 버튼 높이는 44/32.
- 색은 shadcn 색 클래스(`bg-primary`, `text-muted-foreground`, `bg-status-<blocked|waiting|progress|done|quiet>-bg` 등)로 쓴다. 값의 원본은 `app/styles/shadcn.css`.
- 색 변수는 `.adflow` 안에만 있다(레거시 `:root`의 `--border`·`--accent`와 이름이 겹친다). 포털을 쓰는 부품(Dialog, Popover, Select 등)은 `container`를 `.adflow`로 준다. `src/shared/ui/Dialog.tsx`의 `adflowContainer`를 본다.
- 아이콘은 `lucide-react`.

## 화면 문구

버튼, 안내, 빈 상태, 오류, 툴팁처럼 사용자에게 보이는 문구의 규칙이다. 화면별 예시는 `docs/planning/Design-adflow.md`가 맡는다.

- 해요체로 쓴다. 명령형(`-하세요`)과 명사 종결(`필드 없음`)은 쓰지 않는다.
- 오류는 무엇이 안 됐고, 왜 안 됐고, 다음에 무엇을 하면 되는지 쓴다.
- 버튼은 동사 하나(`둘러보기`, `추가하기`).
- 도메인 용어는 루트 `GLOSSARY.md`의 말을 쓴다. 화면 표기를 쉽게 바꿔도 코드 이름은 그대로 둔다.
- 가운뎃점(`·`, `⋅`)으로 두 정보를 잇지 않는다. 핵심 하나만 남기거나, 한 문장으로 쓰거나, 요소를 나눈다. `근거:`·`목표:` 같은 분류 앞머리도 붙이지 않는다. 상태, 역할, 값은 칩으로 보여 준다. 위치는 `›` 경로로 쓴다. 값으로 쓰이는 문자열(역할 값 `팀원·게재` 등)은 그대로 두고 화면 표시만 바꾼다(DesignSystem 13.20절).
- 광고 카피(최종 고객이 보는 글)는 이 규칙 밖이다. 정책서 6·7절(브랜드 프로필, 브랜드 규칙)을 따른다.

## Meta 앱 연결 코드 위치

규칙은 정책서 4.1절이다. 코드 위치만 적는다.

- 자격증명: `lib/meta-credentials.ts`(서버 전용).
- 자격증명이 없을 때 설치 화면(`/install`)으로 보내는 곳: `proxy.ts`.
- 로그인 설정을 동적으로 만드는 곳은 `app/api/auth/[...nextauth]/route.ts` 하나뿐이다. 다른 곳에서 import하는 `authOptions`는 정적이다.

## 공통 UI 규칙

- `shared/ui`는 도메인 타입을 import하지 않는 UI primitive와 도메인 중립 패턴만 둔다.
- 에러 화면은 `@shared/ui/ErrorState`, 폼 label/hint 묶음은 `@shared/ui/FormField`, 체크박스·토글은 각 공통 컴포넌트를 먼저 검토한다.
- `shared/ui`와 같은 역할의 `ErrorCard`, `EmptyState`, `Field`, `Checkbox`, `Toggle`를 페이지 안에 새로 만들지 않는다. 시각적·행동적 차이가 있으면 feature/widget 전용으로 두고 이름을 도메인에 맞게 짓는다.
- `shared/ui` 컴포넌트는 서버 데이터 fetch, 전역 store, 도메인 mutation을 직접 소유하지 않는다. 상태와 action은 feature/widget이 소유하고 공통 UI에는 필요한 값과 이벤트만 전달한다.
- 공통 컴포넌트의 props가 커지거나 callback이 3개를 넘으면 공통화보다 상태 소유 위치를 먼저 재검토한다.

## 작업 전 체크

1. 같은 로직·컴포넌트·타입이 이미 있는지 `rg`로 찾는다.
2. 변경이 어느 계층의 책임인지 확인하고, 여러 계층에 중복 구현하지 않는다.
3. 데이터 흐름에 순차 요청, 불필요한 Client Component, 과한 props serialization이 없는지 확인한다.
4. 조건 분기나 외부 입력 매핑이 있는 새 모듈은 외부 인터페이스 테스트를 함께 검토한다.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
