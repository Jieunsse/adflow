"use client";

// 담당 브랜드 표 (기능 5-1) — 오늘의 결정 아래. 행을 누르면 그 브랜드로 바뀐다.

import { Card } from "@shared/ui/Card";
import { fmtKRW } from "@shared/lib/format";

export type BrandRow = {
  brandProfileId: string;
  brandName: string;
  monthSpend: number;
  budgetCap: number | null;
  runningExperiments: number;
  pendingApprovals: number;
  draftLearnings: number;
  weekMinutes: number;
};

/** 이번 달 예산 사용률(%). 승인된 계획이 없으면 상한이 없어 계산하지 않는다. */
export function budgetUsagePct(row: Pick<BrandRow, "monthSpend" | "budgetCap">): number | null {
  return row.budgetCap && row.budgetCap > 0 ? Math.round((row.monthSpend / row.budgetCap) * 100) : null;
}

export function formatMinutes(min: number): string {
  if (min <= 0) return "0분";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? (m > 0 ? `${h}시간 ${m}분` : `${h}시간`) : `${m}분`;
}

const TH = "text-left font-semibold text-[12px] text-[var(--w-fg-neutral)] px-4 py-2.5";
const TD = "px-4 py-3 text-[13px] text-[var(--w-fg-strong)] [font-variant-numeric:tabular-nums]";

export function BrandTable({ rows, activeId, onSelect }: { rows: BrandRow[]; activeId: string | null; onSelect: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="w-h2 m-0">담당 브랜드</h2>
      {rows.length === 0 ? (
        <Card className="py-8 px-6 font-medium text-[13px] text-[var(--w-fg-neutral)]">
          담당으로 지정된 브랜드가 아직 없어요. 브랜드 정보에서 담당 직원을 정해 주세요.
        </Card>
      ) : (
        <Card className="p-0 overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-[var(--w-line-alternative)]">
                <th className={TH}>브랜드</th>
                <th className={TH}>이번 달 예산 사용률</th>
                <th className={TH}>진행 중 실험</th>
                <th className={TH}>승인 대기</th>
                <th className={TH}>확정 안 된 기록</th>
                <th className={TH}>이번 주 작업 시간</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const pct = budgetUsagePct(r);
                return (
                  <tr
                    key={r.brandProfileId}
                    className="border-b border-[var(--w-line-alternative)] last:border-b-0 hover:bg-[var(--w-bg-alternative)]"
                  >
                    <td className={TD}>
                      <button
                        type="button"
                        onClick={() => onSelect(r.brandProfileId)}
                        className="font-semibold text-left bg-transparent border-0 p-0 cursor-pointer text-[var(--w-fg-strong)] underline-offset-2 hover:underline"
                        aria-current={r.brandProfileId === activeId ? "true" : undefined}
                      >
                        {r.brandName}
                      </button>
                    </td>
                    <td className={TD}>
                      {pct == null ? (
                        <span className="text-[var(--w-fg-neutral)]">승인된 계획 없음</span>
                      ) : (
                        <span style={pct >= 100 ? { color: "var(--w-status-negative)" } : undefined}>
                          {pct}% <span className="text-[var(--w-fg-neutral)]">({fmtKRW(r.monthSpend)} / {fmtKRW(r.budgetCap ?? 0)})</span>
                        </span>
                      )}
                    </td>
                    <td className={TD}>{r.runningExperiments}개</td>
                    <td className={TD}>{r.pendingApprovals}건</td>
                    <td className={TD}>{r.draftLearnings}개</td>
                    <td className={TD}>{formatMinutes(r.weekMinutes)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
