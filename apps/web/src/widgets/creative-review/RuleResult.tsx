"use client";

// 브랜드 규칙 검사 결과 (기능 2-1 아래 칸, 승인 상세 7-2). 어긴 규칙마다 규칙 이름과 고치는 방법을 보여 준다.

import { Chip } from "@shared/ui/Chip";
import type { RuleCheck } from "@entities/ab-test/tournament/creative-api";

export function RuleResult({ check, stale }: { check: RuleCheck; stale?: boolean }) {
  return (
    <section className="flex flex-col gap-2" aria-label="브랜드 규칙 검사 결과">
      <div className="flex items-center gap-2 flex-wrap">
        <h2 className="m-0 font-bold text-[15px] text-[var(--w-fg-strong)]">브랜드 규칙 검사</h2>
        <Chip variant={check.blocks > 0 ? "issue" : "live"} dot>{check.blocks > 0 ? `막기 ${check.blocks}개` : "막기 없음"}</Chip>
        {check.warns > 0 && <Chip variant="paused" dot>경고 {check.warns}개</Chip>}
        {stale && <span className="w-caption text-[var(--w-fg-alternative)]">저장하면 새 내용으로 다시 검사해요.</span>}
      </div>
      {check.violations.length === 0 ? (
        <p className="m-0 font-medium text-[13px] text-[var(--w-fg-neutral)]">어긴 규칙이 없어요.</p>
      ) : (
        <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
          {check.violations.map((v, i) => (
            <li key={i} className="flex items-start gap-2 font-medium text-[13px] leading-[1.5] text-[var(--w-fg-strong)]">
              <Chip variant={v.severity === "block" ? "issue" : "paused"} size="sm">{v.severity === "block" ? "막기" : "경고"}</Chip>
              <span><b>{v.rule}</b> · {v.message}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
