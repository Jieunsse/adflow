"use client";

// 승인 상세 (기능 7-2). /approvals 오른쪽 패널과 실험 상세의 승인 대기 칸이 같이 쓴다.
// 두 소재, 바꾸는 요소, 가설, 예산, 규칙 검사 결과를 보여 주고 담당 직원과 팀장은 승인하거나 반려한다.

import { useState } from "react";
import Link from "next/link";
import { Button } from "@shared/ui/Button";
import { Callout } from "@shared/ui/Callout";
import { elementLabel } from "@entities/ab-test/tournament/experiment";
import type { ApprovalEntry, LaunchFailure } from "@entities/ab-test/tournament/creative-api";
import { CreativePreview } from "./CreativePreview";
import { RuleResult } from "./RuleResult";

const won = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}원`;
const MIN_REASON = 10;

/** 걸린 검사 하나와 바로가기 버튼 (정책서 11.1). 바깥 주소(Meta 광고 관리자 등)는 새 창으로 연다. */
export function FailureNotice({ failure }: { failure: LaunchFailure }) {
  const external = failure.fixPath?.startsWith("http");
  const label = failure.code === "connection" ? "계정 연결로 가기" : failure.fixPath?.endsWith("/creative") ? "소재 화면으로 가기" : external ? "Meta에서 확인하기" : "바로 가기";
  return (
    <Callout tone="cautionary" icon="warn" size="sm" actions={
      failure.fixPath ? (
        external ? (
          <a href={failure.fixPath} target="_blank" rel="noreferrer" className="inline-flex items-center h-8 px-3 rounded-lg text-[13px] font-semibold border border-[var(--w-line-normal)] text-[var(--w-fg-strong)] no-underline">{label}</a>
        ) : (
          <Link href={failure.fixPath} className="inline-flex items-center h-8 px-3 rounded-lg text-[13px] font-semibold border border-[var(--w-line-normal)] text-[var(--w-fg-strong)] no-underline">{label}</Link>
        )
      ) : undefined
    }>
      {failure.message}
    </Callout>
  );
}

export function ApprovalDetail({ entry, busy, onApprove, onReject }: {
  entry: ApprovalEntry;
  busy: boolean;
  onApprove: () => void;
  onReject: (reason: string) => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const t = entry.tournament;
  const days = t.delivery?.roundDays ?? 0;
  const b = entry.budget;
  const overCap = b.hasPlan && b.remaining < 0;
  const blockedByCap = overCap && b.enforced;
  const challenger = t.pendingChallenger;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="font-bold text-[16px] text-[var(--w-fg-strong)]">{t.productName}</div>
        <div className="w-caption text-[var(--w-fg-neutral)]">
          {entry.brandName ? `${entry.brandName} · ` : ""}
          {t.launchRequest?.requestedBy ?? "팀원"} 요청
        </div>
      </div>

      {t.hypothesisText && (
        <p className="m-0 font-medium text-[13px] leading-[1.5] text-[var(--w-fg-strong)]">
          가설: {t.hypothesisText}
          {t.changeElement ? ` · 바꾸는 요소: ${elementLabel(t.changeElement)}` : ""}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <CreativePreview title="기준 소재" variant={t.champion} ratio="1:1" />
        {challenger && <CreativePreview title="도전 소재" variant={challenger} ratio="1:1" changed={t.changeElement} violations={entry.check.violations} />}
      </div>

      <RuleResult check={entry.check} />

      {entry.failure && <FailureNotice failure={entry.failure} />}

      {b.hasPlan && (
        <dl className="m-0 grid grid-cols-3 gap-2 p-3 rounded-xl border border-[var(--w-line-normal)]">
          <Money label="이번 달 상한" value={won(b.cap)} />
          <Money label="이미 쓴 금액" value={won(b.used)} />
          <Money label="승인하면 남는 금액" value={won(b.remaining)} bad={overCap} />
        </dl>
      )}
      {blockedByCap && (
        <Callout tone="negative" icon="warn" size="sm">이번 달 예산 상한을 넘어요. 고객에게 상한을 늘려 달라고 요청해 주세요.</Callout>
      )}

      <div className="flex items-center justify-between gap-3 py-3 px-4 rounded-xl border border-[var(--w-line-normal)]">
        <span className="font-medium text-[13px] text-[var(--w-fg-neutral)]">예상 총비용 · 하루 {won(t.dailyBudget)} × {days}일</span>
        <span className="font-bold text-[16px] text-[var(--w-fg-strong)]">{won(entry.estimatedTotal)}</span>
      </div>

      {!entry.canApprove ? (
        <span className="self-end font-medium text-[13px] text-[var(--w-fg-neutral)]">이 브랜드의 담당 직원과 팀장이 승인해요.</span>
      ) : rejecting ? (
        <div className="flex flex-col gap-2">
          <label htmlFor={`reject-${t.id}`} className="font-semibold text-[13px] text-[var(--w-fg-strong)]">반려 이유 ({MIN_REASON}자 이상)</label>
          <textarea
            id={`reject-${t.id}`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            className="w-full rounded-lg border border-[var(--w-line-normal)] p-3 text-[13px] text-[var(--w-fg-strong)] bg-[var(--w-bg-elevated)]"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setRejecting(false)}>취소</Button>
            <Button variant="primary" type="button" disabled={busy || reason.trim().length < MIN_REASON} onClick={() => onReject(reason.trim())}>반려하기</Button>
          </div>
        </div>
      ) : (
        <div className="flex justify-end gap-2">
          <Button variant="secondary" type="button" disabled={busy} onClick={() => setRejecting(true)}>반려하기</Button>
          <Button variant="primary" type="button" disabled={busy || blockedByCap || !!entry.failure} onClick={onApprove}>승인하고 게재하기</Button>
        </div>
      )}
    </div>
  );
}

function Money({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  return (
    <div>
      <dt className="w-caption text-[var(--w-fg-alternative)]">{label}</dt>
      <dd className={`m-0 font-semibold text-[13px] ${bad ? "text-[var(--w-status-negative)]" : "text-[var(--w-fg-strong)]"}`}>{value}</dd>
    </div>
  );
}
