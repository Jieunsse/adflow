"use client";

// 과거 기록 화면 (기능명세 9-1). 브랜드의 "과거 기록 (참고)" 탭과 고객사 진단 탭이 같이 쓴다.
// 과거 기록은 브랜드 지식이 아니라 참고용이다 (정책서 14.3).

import Link from "next/link";
import { Button } from "@shared/ui/Button";
import { Card } from "@shared/ui/Card";
import { Chip } from "@shared/ui/Chip";
import { Skeleton } from "@shared/ui/Skeleton";
import { experimentLink, type HistoryView } from "../model";

const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("ko-KR") : "—");
const won = (n?: number) => (n == null ? "—" : `${Math.round(n).toLocaleString("ko-KR")}원`);

export function PastAdsPanel({ history, isLoading, importing, onImport, importLabel = "다시 가져오기", openExperiment }: {
  history: HistoryView | undefined;
  isLoading: boolean;
  importing: boolean;
  onImport: () => void;
  importLabel?: string;
  /** true 면 가설 후보를 눌러 실험 만들기를 연다. 진단 화면은 실험을 만들지 않으니 끈다. */
  openExperiment: boolean;
}) {
  if (isLoading) return <Skeleton className="h-24 w-full" />;
  const last = history?.lastImport;
  const running = last?.status === "running";

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-5 flex flex-col gap-3">
        {running ? (
          <div className="flex flex-col gap-2" role="status">
            <span className="font-semibold text-[14px] text-[var(--w-fg-strong)]">지난 광고를 불러오는 중이에요</span>
            <div className="h-2 rounded-full bg-[var(--w-bg-neutral)] overflow-hidden">
              <div className="h-full bg-[var(--w-primary-normal)]" style={{ width: `${last?.progress ?? 0}%` }} />
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 flex-wrap">
            <span className="font-semibold text-[14px] text-[var(--w-fg-strong)]">
              {last?.status === "done"
                ? `최근 12개월 광고 ${last.adCount ?? 0}개를 가져왔어요. ${fmtDate(last.finishedAt)}에 끝났어요`
                : last?.status === "failed"
                  ? (last.error ?? "지난 광고를 가져오지 못했어요. 다시 가져와 주세요.")
                  : "아직 가져온 지난 광고가 없어요."}
            </span>
            <Button className="ml-auto" variant={last ? "secondary" : "primary"} type="button" disabled={importing} onClick={onImport}>
              {last ? importLabel : "가져오기"}
            </Button>
          </div>
        )}
      </Card>

      {(history?.candidates.length ?? 0) > 0 && (
        <Card className="p-5 flex flex-col gap-2">
          <h2 className="m-0 font-bold text-[15px] text-[var(--w-fg-strong)]">시험해 볼 만한 것</h2>
          {history!.candidates.map((c) => (
            <div key={c.hypothesis} className="flex items-center gap-3 border-b border-[var(--w-line-normal)] pb-2 last:border-b-0">
              <Chip variant="neutral">{c.element === "primary_text" ? "본문" : "헤드라인"}</Chip>
              <span className="flex-1 font-medium text-[14px] text-[var(--w-fg-strong)]">{c.hypothesis}</span>
              {openExperiment && (
                <Link href={experimentLink(c)}>
                  <Button variant="secondary" type="button">실험 만들기</Button>
                </Link>
              )}
            </div>
          ))}
        </Card>
      )}

      {(history?.ads.length ?? 0) > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {history!.ads.map((a) => (
            <Card key={a.id} className="p-4 flex gap-3">
              {a.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={a.imageUrl} alt="" className="w-20 h-20 rounded-lg object-cover shrink-0" />
              )}
              <div className="flex flex-col gap-1 min-w-0">
                <Chip variant="ended">참고</Chip>
                <span className="font-semibold text-[14px] text-[var(--w-fg-strong)] truncate">{a.headline ?? a.name ?? "이름 없는 광고"}</span>
                {a.primaryText && <span className="font-medium text-[12px] text-[var(--w-fg-neutral)] line-clamp-2">{a.primaryText}</span>}
                <span className="font-medium text-[12px] text-[var(--w-fg-neutral)]">
                  {fmtDate(a.startedAt)} ~ {fmtDate(a.endedAt)}, 광고비 {won(a.spend)}, 클릭률 {a.ctr?.toFixed(1) ?? "—"}%
                </span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
