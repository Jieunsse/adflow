# AI Agents Guide

이 프로젝트의 모든 AI 에이전트 행동 규칙이에요. Claude Code, Codex, GitHub에서 도는 에이전트 모두 이 파일을 따라요.
도메인 용어는 [`GLOSSARY.md`](./GLOSSARY.md)의 말을 써요. 기준 축 리뷰는 이 파일과 [`CODING_STANDARDS.md`](./CODING_STANDARDS.md)를 봐요.

## 일하는 흐름

기획, 정책, 디자인은 `docs/planning/`과 피그마에서 정해요. 기능명세가 정해진 뒤부터 머지까지는 아래 순서예요.

1. **설계 세션**: 기능명세(`docs/planning/Features-adflow.md`)의 기능 번호 하나에 세션 하나. `grill-with-docs` → `to-spec`(부모 이슈, 제목에 기능 번호) → `to-tickets`(하위 이슈). 화면이 바뀌는 티켓은 「구현 대기」와 피그마 노드 링크, API·로직만 바뀌는 티켓은 「팩토리 구현」. API가 바뀌면 스펙에 `packages/contracts/openapi.json`의 바뀌는 부분을 적어요.
2. **구현 세션**: 티켓 하나에 새 세션 하나. 티켓만 보고 시작해요. 아래 「테스트」 순서로 구현해요.
3. **두 축 리뷰**: 맥락 없는 새 세션 둘이 따로 봐요. 기준 축은 이 파일과 `CODING_STANDARDS.md`, 스펙 축은 연결된 스펙 이슈와 대조해요. 그 뒤 PR을 열어요.
4. **머지**: 사람이 「리뷰 위치」를 읽고 체크한 뒤 squash로 머지해요. 에이전트는 「읽고 이해함」 체크박스를 체크하지 않아요.
5. **retro**: 사람이 연 구현 세션이 끝날 때 그 세션 안에서 해요. 기계적인 실수는 lint·CI 규칙으로, 판단이 필요한 것은 `CODING_STANDARDS.md`에 더해요.

한 주 일정(월요일 `/triage`, 금요일 구조 점검과 리팩토링)과 결정 이유는 [`docs/engineering/matt-pocock-flow.md`](./docs/engineering/matt-pocock-flow.md)에 있어요.

## 테스트

동작이 바뀌는 티켓은 테스트를 먼저 써요([ADR-0001](./docs/adr/0001-test-first-at-the-highest-boundary.md)).

1. **경계 목록**: 이 티켓에서 틀리면 안 되는 것(보안, 동시성, 트랜잭션, Meta API 실패, 예산과 상한)을 「어느 경계에서 무엇을 확인할지」 목록으로 적고 구현 전에 확인받아요.
2. **한 사이클씩**: 테스트 하나를 쓰고 실패를 확인한 뒤 통과할 만큼만 구현해요. 사이클마다 결과를 보고에 한 줄씩 남겨요.
3. **바꾼 모듈 검사**: 묻지 않고 돌려요. web은 `pnpm exec tsc --noEmit`, 바꾼 파일의 `pnpm exec vitest run <경로>`, `pnpm lint`. api는 `./gradlew test`. 전체 테스트와 `integrationTest`는 CI가 돌려요.

- 경계는 단위(Vitest·JUnit), 통합(Testcontainers), E2E(Playwright) 중 가장 높은 하나를 골라요. web은 화면 위젯·라우트 핸들러, api는 컨트롤러·서비스예요. 낮은 경계는 그곳에서만 드러나는 실패일 때만 더해요.
- 테스트는 레포 방식대로 둬요: Vitest는 모듈 옆 `*.test.ts`, JUnit은 H2, 통합은 `src/integrationTest`, E2E는 `apps/web/e2e`.
- 기대값은 정해진 숫자, 골든 픽스처, 정책서에서 가져와요.
- 이미 통과한 테스트가 틀렸다고 보이면 고치지 말고 멈추고 보고해요.
- 금지하는 테스트 세 가지는 `CODING_STANDARDS.md` 1절에 있어요.
- ponytail은 구현 코드의 양만 정해요. 테스트 개수와 종류는 경계 목록이 정해요. ponytail의 assert 자체 점검은 쓰지 않아요.

## 절대 규칙

- DO NOT `.env.local` 커밋 (`.gitignore` 막혀있지만 force-add 도 금지).
- DO NOT 사용자 동의 없이 destructive git (`reset --hard`, `push --force`, `branch -D`).
- DO NOT 새 패키지 사용자 확인 없이 설치. 패키지 관리자는 pnpm (`npm install` 금지 — `package-lock.json` 이 다시 생긴다).
- DO NOT 코드가 스스로 설명하는 내용을 주석으로 반복. 주석은 "왜"가 비자명할 때만 (숨은 제약·workaround·놀라운 동작).
- DO NOT `Co-Authored-By:` 형식의 트레일러를 커밋 메시지에 포함하지 말 것.
- 레포와 이슈는 공개예요. 고객사 이름, 계약 조건, 광고 계정 번호는 이슈·PR·커밋·문서에 적지 않아요.

## 브랜치와 제목

- 브랜치: `<종류>/<이슈 번호>-<영어 설명>` (예: `fix/42-launch-approval-limit`). `docs`·`chore`·`ci`·`build`·`style`은 이슈 번호를 빼도 돼요. 이슈 없이 여는 자동 PR은 `<종류>/auto-<설명>`.
- 커밋·PR 제목: `<종류>(<영역>): <한글 설명>`. PR 제목은 첫 커밋 제목과 같은 형식이에요.
- 종류: `feat` `fix` `refactor` `perf` `test` `docs` `style` `build` `ci` `chore` `revert`. 화면 모양이 바뀌면 `style`이 아니라 `fix`나 `feat`이에요. `style`은 포매팅만 바꿀 때예요.
- 영역: `experiment` `launch` `learning` `plan` `report` `today` `notification` `brand` `client` `portal` `workspace` `auth` `meta` `design` `legacy` `infra` `ci`. 코드 폴더가 옛 이름이어도 영역은 이 이름이에요. 각 영역의 범위는 [`docs/engineering/github-conventions.md`](./docs/engineering/github-conventions.md) 「영역」에 있어요.

## PR 본문

`.github/pull_request_template.md`의 칸을 그대로 채워요. `pr-rules` 검사가 칸, 요약 문장 수, 리뷰 위치, 금지어, 스크린샷을 봐요.

- `pr` 스킬의 그림은 요약 아래, 전후 증거는 검증과 스크린샷, 머지 위험(되돌릴 수 있는지, 영향 범위)은 롤백과 리뷰 위치에 넣어요.
- 리뷰 위치에 넣을 곳은 `CODING_STANDARDS.md` 2절이에요.
- 문장의 주어는 사람(마케터, 고객사)으로, 그 사람이 겪는 일(화면, 오류, 기다리는 시간)로 써요.

## 화면 작업

`apps/web` 작업은 [apps/web/AGENTS.md](./apps/web/AGENTS.md)를 먼저 읽어요. 디자인 토큰, 새 UI 부품, 화면 문구, Meta 코드 위치가 거기 있어요. 디자인 규칙 중 raw 색, 임의 글자 크기, 단계 밖 둥글기, 인라인 그림자는 lint가 막아요.

## Agent skills

### Issue tracker

이슈와 스펙은 GitHub Issues(`Jieunsse/adflow`)에 있어요. 양식, 브랜치, 칸반 규칙은 `docs/engineering/github-conventions.md`. See `docs/agents/issue-tracker.md`.

### Triage labels

상태 라벨은 검토 대기, 정보 필요, 팩토리 구현, 구현 대기, 취소예요. 맷 포콕 역할 이름과의 대응은 `docs/agents/triage-labels.md`.

### Domain docs

single-context: 루트 `GLOSSARY.md`와 `docs/adr/`. See `docs/agents/domain.md`.
