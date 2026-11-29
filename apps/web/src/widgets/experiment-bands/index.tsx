"use client";

// 실험 상세(화면 3-1)의 띠 — 판정 완료·판정 불가·멈춤 (기능 3·13). 상세 페이지가 길어 따로 뺐다.

import Link from "next/link";
import { useEffect, useState } from "react";
import Icon from "@shared/ui/Icon";
import { Button } from "@shared/ui/Button";
import { Callout } from "@shared/ui/Callout";
import { thisAndNextMonth } from "@entities/monthly-plan/model";
import { elementLabel, EXPERIMENT_STATE_LABEL } from "@entities/ab-test/tournament/experiment";
import { fetchSuggestions, type Suggestions } from "@entities/ab-test/tournament/experiment-api";
import type { Tournament, TourRound } from "@entities/ab-test/tournament/engine";
import { purchaseCell } from "@entities/ab-test/tournament/purchase-summary";

const krw = (n: number) => `${Math.round(n).toLocaleString()}원`;

/** 가설·바꾸는 요소·상태 한 줄 — 새 화면이 만든 실험에만 보인다. */
export function ExperimentInfo({ t }: { t: Tournament }) {
  if (!t.hypothesisText) return null;
  return (
    <div className="flex flex-col gap-1 py-3 px-4 rounded-xl bg-[var(--w-bg-elevated)] border border-[var(--w-line-normal)]">
      <div className="font-semibold text-[12px] text-[var(--w-fg-alternative)]">
        {t.experimentState ? EXPERIMENT_STATE_LABEL[t.experimentState] : ""}
        {t.changeElement ? ` (바꾸는 것 ${elementLabel(t.changeElement)})` : ""}
      </div>
      <div className="font-semibold text-[14px] leading-[1.5] text-[var(--w-fg-strong)]">{t.hypothesisText}</div>
    </div>
  );
}

/** 멈춤 띠 (기능 13). 상한 때문이면 [계획 고치기], 아니면 [다시 시작]. */
export function StopBand({
  t, busy, launchFailed, onRetry,
}: { t: Tournament; busy: boolean; launchFailed: boolean; onRetry: () => void }) {
  if (!t.lastError) return null;
  const capStop = t.stopReason === "monthly_cap";
  const [thisMonth] = thisAndNextMonth();
  return (
    <Callout
      tone="negative"
      icon="warn"
      title={launchFailed ? "Meta에 올리지 못했어요" : t.stopReason ? capStop ? "이번 달 예산 상한에 닿아 멈췄어요" : "광고비에 이상이 있어 멈췄어요" : "자동 진행이 멈췄어요"}
      actions={
        <div className="flex gap-2">
          {capStop && (
            <Link
              href={`/plans/${encodeURIComponent(t.brandProfileId)}/${thisMonth}`}
              className="inline-flex items-center h-8 px-3 rounded-lg text-[13px] font-semibold bg-[var(--w-primary-normal)] text-white no-underline"
            >
              계획 고치기
            </Link>
          )}
          <Button variant="secondary" size="sm" type="button" disabled={busy} onClick={onRetry}>
            {busy ? <><Icon name="spinner" size={14} spin /> 처리 중…</> : launchFailed ? "다시 올리기" : "다시 시작"}
          </Button>
        </div>
      }
    >
      <span className="font-medium text-[13px] leading-[1.5] text-[var(--w-status-negative)]">{t.lastError}</span>
    </Callout>
  );
}

/** 판정 불가 띠 (정책서 13.3) — 제안 두 개. 금액은 서버가 계산한다. */
export function UnjudgeableBand({
  t, round, busy, canDecide, onExtend, onRaise,
}: { t: Tournament; round: TourRound; busy: boolean; canDecide: boolean; onExtend: () => void; onRaise: () => void }) {
  const [s, setS] = useState<Suggestions | null>(null);
  useEffect(() => {
    let alive = true;
    fetchSuggestions(t.id).then((v) => alive && setS(v)).catch(() => {});
    return () => { alive = false; };
  }, [t.id, t.periodExtended]);

  const short = round.impressionShortfall ?? 0;
  return (
    <div className="flex flex-col gap-3 py-3 px-4 rounded-xl bg-[var(--w-bg-alternative)] border border-[var(--w-line-normal)]">
      <div>
        <div className="font-bold text-[14px] text-[var(--w-fg-strong)]">노출이 {short.toLocaleString()}회 모자라서 판정하지 못했어요</div>
        <div className="font-medium text-[13px] leading-[1.5] text-[var(--w-fg-neutral)] mt-0.5">
          실험 기간이 끝났는데 소재마다 노출 1,000회를 채우지 못했어요. 아래 둘 중 하나를 한 번만 고를 수 있어요.
        </div>
      </div>
      {s?.available ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" type="button" disabled={busy || !canDecide} onClick={onExtend}>
            기간 {s.extendDays}일 늘리기
          </Button>
          <Button variant="secondary" size="sm" type="button" disabled={busy || !canDecide} onClick={onRaise}>
            하루 예산 {krw(s.suggestedDailyBudget)}으로 늘리기
          </Button>
        </div>
      ) : (
        <div className="font-medium text-[13px] text-[var(--w-fg-neutral)]">
          {t.periodExtended ? "이미 한 번 늘렸어요. 더 늘릴 수 없어요." : "제안을 불러오는 중이에요."}
        </div>
      )}
      {!canDecide && (
        <div className="w-caption text-[var(--w-fg-alternative)]">팀장과 게재 담당 팀원만 늘릴 수 있어요. 팀장에게 요청해 주세요.</div>
      )}
    </div>
  );
}

const pct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;

/**
 * 판정 완료 띠 (정책서 13.2). 이겼는지는 판정 상태와 이긴 쪽으로 정한다.
 * 구매 수·ROAS·구매당 비용은 승패에 쓰지 않는 참고 값이고 Meta 기준이다. Meta 가 구매를 세지 않았으면 비어 있다.
 */
export function DecisionResultBand({ round }: { round: TourRound }) {
  const v = round.verdict;
  const title =
    v?.state === "winner" ? (round.rawWinner === "B" ? "도전 소재가 이겼어요" : "기준 소재가 이겼어요") : "차이가 없었어요";
  const lift = v && v.ctrA > 0 ? ((v.ctrB - v.ctrA) / v.ctrA) * 100 : null;
  const a = purchaseCell(round.adKpis?.[0]);
  const b = purchaseCell(round.adKpis?.[1]);
  const rows: [string, string, string][] = [
    ["구매 수", a.purchases, b.purchases],
    ["ROAS", a.roas, b.roas],
    ["구매당 비용", a.cpa, b.cpa],
  ];
  return (
    <div className="flex flex-col gap-3 py-3 px-4 rounded-xl bg-[var(--w-primary-soft)] border border-[var(--w-primary-weak)]">
      <div className="font-bold text-[15px] text-[var(--w-primary-press)]">{title}</div>
      {v && (
        <div className="font-medium text-[13px] leading-[1.5] text-[var(--w-fg-strong)]">
          기준 {v.ctrA.toFixed(2)}, 도전 {v.ctrB.toFixed(2)}
          {lift !== null ? `, 차이 ${pct(lift)}` : ""}. 신뢰도 {Math.round(v.confidence * 100)}%
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-2.5 rounded-lg bg-[var(--w-bg-elevated)]">
        {rows.map(([l, x, y]) => (
          <div key={l}>
            <div className="w-caption text-[var(--w-fg-alternative)]">{l} (Meta 기준)</div>
            <div className="font-semibold text-[13px] text-[var(--w-fg-neutral)]">기준 {x}, 도전 {y}</div>
          </div>
        ))}
        <div className="sm:col-span-3 w-caption text-[var(--w-fg-alternative)]">참고만 해요. 이긴 쪽을 정하는 데는 쓰지 않아요.</div>
      </div>
      <Link href="/learnings" className="self-start inline-flex items-center h-8 px-3 rounded-lg text-[13px] font-semibold bg-[var(--w-primary-normal)] text-white no-underline">
        배운 것 확인하기
      </Link>
    </div>
  );
}
