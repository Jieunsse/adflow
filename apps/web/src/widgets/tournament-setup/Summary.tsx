"use client";

// 오른쪽 "이 실험" 요약 (명세 화면 1-1). 네 줄이 다 차야 저장 버튼이 눌린다.
// 1,024px 미만에서는 화면 아래 띠로 바뀐다 — 띠에는 예상 총비용과 버튼만 두고, 누르면 요약 전체가 펼쳐진다.

import { useState } from "react";
import { Button } from "@shared/ui/Button";
import Icon from "@shared/ui/Icon";
import { elementLabel, summaryLines, type ExperimentDraft } from "@entities/ab-test/tournament/experiment";

const krw = (n: number) => `${Math.round(n).toLocaleString()}원`;

type Props = {
  draft: ExperimentDraft;
  cost: number;
  remaining: number | null; // 이번 달 상한까지 남은 금액. 계획이 없는 브랜드는 null
  over: boolean;
  ready: boolean;
  saving: boolean;
  onSave: () => void;
};

function Lines({ draft, cost, remaining, over }: Pick<Props, "draft" | "cost" | "remaining" | "over">) {
  const lines = summaryLines(draft);
  const hint = (k: string) => lines.find((l) => l.key === k)!;
  const row = (key: "product" | "hypothesis" | "element" | "budget", label: string, value: string) => {
    const l = hint(key);
    return (
      <div className="flex flex-col gap-0.5">
        <span className="font-semibold text-[12px] leading-none text-[var(--w-fg-alternative)]">{label}</span>
        {l.filled ? (
          <span className="font-semibold text-[14px] leading-[1.5] text-[var(--w-fg-strong)] break-words">{value}</span>
        ) : (
          <span className="font-medium text-[13px] leading-[1.5] text-[var(--w-fg-alternative)]">{l.hint}</span>
        )}
      </div>
    );
  };
  return (
    <div className="flex flex-col gap-3.5">
      {row("product", "상품", draft.product)}
      {row("hypothesis", "가설", draft.hypothesis.trim())}
      {row("element", "바꾸는 것", elementLabel(draft.element ?? undefined))}
      {row("budget", "예상 총비용", `${krw(draft.dailyBudget)} × ${draft.days}일 = ${krw(cost)}`)}
      {remaining !== null && (
        <div className="flex flex-col gap-0.5">
          <span className="font-semibold text-[12px] leading-none text-[var(--w-fg-alternative)]">이번 달 상한까지 남은 금액</span>
          <span className="font-semibold text-[14px] leading-[1.5] text-[var(--w-fg-strong)]">{krw(remaining)}</span>
        </div>
      )}
      {over && (
        <div className="flex items-start gap-2 py-2.5 px-3 rounded-lg bg-[var(--w-status-cautionary-soft)] border border-[var(--w-status-cautionary-line)]">
          <Icon name="warn" size={14} style={{ color: "var(--w-status-cautionary)", flex: "0 0 auto", marginTop: 1 }} />
          <span className="font-medium text-[12px] leading-[1.5] text-[var(--w-fg-strong)]">
            예상 총비용이 남은 금액을 넘어요. 저장은 되지만 게재를 요청할 때 막혀요. 월간 계획의 상한을 먼저 늘려 주세요.
          </span>
        </div>
      )}
    </div>
  );
}

export function Summary(props: Props) {
  const [open, setOpen] = useState(false);
  const button = (
    <Button variant="primary" type="button" disabled={!props.ready || props.saving} onClick={props.onSave} className="w-full">
      {props.saving ? "저장 중…" : "저장하고 소재 만들기"}
    </Button>
  );
  return (
    <>
      {/* 넓은 화면 — 오른쪽에 고정 */}
      <aside className="hidden lg:flex lg:sticky lg:top-6 flex-col gap-4 p-5 rounded-xl bg-[var(--w-bg-elevated)] border border-[var(--w-line-normal)] shadow-[var(--w-shadow-card)]">
        <h2 className="m-0 w-h4 text-[var(--w-fg-strong)]">이 실험</h2>
        <Lines {...props} />
        {button}
      </aside>

      {/* 좁은 화면 — 아래 띠 */}
      <div className="lg:hidden fixed inset-x-0 bottom-0 z-20 bg-[var(--w-bg-elevated)] border-t border-[var(--w-line-normal)] shadow-[var(--w-shadow-emphasize)]">
        {open && (
          <div className="p-4 max-h-[60vh] overflow-auto border-b border-[var(--w-line-normal)]">
            <Lines {...props} />
          </div>
        )}
        <div className="flex items-center gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="flex-1 min-w-0 text-left bg-transparent border-none p-0 cursor-pointer"
          >
            <span className="block font-semibold text-[12px] text-[var(--w-fg-alternative)]">예상 총비용 · 눌러서 {open ? "접기" : "펼치기"}</span>
            <span className={`block font-bold text-[16px] ${props.over ? "text-[var(--w-status-negative)]" : "text-[var(--w-fg-strong)]"}`}>{krw(props.cost)}</span>
          </button>
          <Button variant="primary" type="button" disabled={!props.ready || props.saving} onClick={props.onSave}>
            {props.saving ? "저장 중…" : "저장하기"}
          </Button>
        </div>
      </div>
    </>
  );
}
