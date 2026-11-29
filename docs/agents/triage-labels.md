# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker | Meaning |
| -------------------------- | -------------------- | ------- |
| `needs-triage`             | `검토 대기`          | 사람이 판단해야 한다. 월요일 아침 `/triage`에서 본다 |
| `needs-info`               | `정보 필요`          | 더 알아봐야 진행할 수 있다(고객사 답, Meta 정책 확인 등) |
| `ready-for-agent`          | `팩토리 구현`        | 브리프가 붙어 있다. 사람 없이 AI가 구현한다 |
| `ready-for-human`          | `구현 대기`          | 브리프가 붙어 있다. 디자인 판단, Meta 실계정, 손 테스트가 필요해 사람이 AI 세션을 열고 구현한다 |
| `wontfix`                  | `취소`               | 하지 않는다. 이유를 댓글로 남기고 닫는다 |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

Issue kind labels: `bug` → `버그`, `enhancement` → `기능`. Tickets have no kind label; they are sub-issues of a feature issue.

Wayfinder labels: `wayfinder:map` → `로드맵`, `wayfinder:research` → `조사`, `wayfinder:prototype` → `프로토타입`, `wayfinder:grilling` → `논의`, `wayfinder:task` → `작업`.

An issue carries one kind label and one state label at most. Full label rules: `docs/engineering/github-conventions.md`.
