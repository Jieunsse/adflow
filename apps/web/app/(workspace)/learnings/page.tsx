"use client";

// 광고 노하우 — 배운 것 목록 (기능명세 4-1). 지금 고른 브랜드의 기록을 확정·초안·보관·과거 기록 탭으로 나눠 보여 준다.
// 숫자와 결과는 고칠 수 없고, 문장만 고친다. 확정한 기록만 다음 실험의 가설에 쓴다 (정책서 14.2·14.4).
// 카드를 누르면 오른쪽에 상세가 열린다 (4-2). 과거 기록은 지난 광고를 가져온 참고 자료라 지식이 되지 않는다 (14.3).

import { useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@shared/ui/Button";
import { Card } from "@shared/ui/Card";
import { Chip } from "@shared/ui/Chip";
import { Skeleton } from "@shared/ui/Skeleton";
import { useToast } from "@shared/ui/Toast";
import { useBrandProfileStorage } from "@features/brand-profile/model/useBrandProfileStorage";
import {
  NO_FILTER,
  ctrDiff,
  filterLearnings,
  otherRecordsOfSameElement,
  type Filters,
  type Learning,
  type LearningStatus,
} from "@entities/learning/model";
import { historyJson, historyRefetchInterval, type HistoryView } from "@entities/history/model";
import { PastAdsPanel } from "@entities/history/ui/PastAdsPanel";
import { LearningDetailPanel, RESULT } from "./LearningDetailPanel";

type Tab = LearningStatus | "history";

const TABS: { key: Tab; label: string }[] = [
  { key: "confirmed", label: "확정" },
  { key: "draft", label: "초안" },
  { key: "archived", label: "보관" },
  { key: "history", label: "과거 기록 (참고)" },
];

const STALE_MS = 7 * 24 * 60 * 60 * 1000;
const SELECT = "rounded-lg border border-[var(--w-line-normal)] p-2 text-[13px] font-medium text-[var(--w-fg-strong)] bg-[var(--w-bg-elevated)]";

async function send(url: string, method: "PUT" | "POST", body?: object): Promise<void> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? "저장하지 못했어요. 잠시 뒤 다시 해 주세요.");
  }
}

export default function LearningsPage() {
  const { data: session } = useSession();
  const { activeId, profiles } = useBrandProfileStorage();
  const brandName = profiles.find((p) => p.id === activeId)?.name;
  const [tab, setTab] = useState<Tab>("draft");
  const [filters, setFilters] = useState<Filters>(NO_FILTER);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openedAt] = useState(() => Date.now());
  const qc = useQueryClient();
  const showToast = useToast();
  const canDecide = session?.role === "팀장" || session?.role === "팀원·게재";
  const enabled = !!activeId && !session?.browseMode;

  const q = useQuery({
    queryKey: ["learnings", activeId],
    queryFn: async () => {
      const res = await fetch(`/api/learnings?brandProfileId=${encodeURIComponent(activeId!)}`);
      if (!res.ok) throw new Error("배운 것을 불러오지 못했어요.");
      return ((await res.json()) as { items: Learning[] }).items;
    },
    enabled,
  });
  const all = q.data ?? [];
  const list = tab === "history" ? [] : filterLearnings(all.filter((l) => l.status === tab), filters, openedAt);
  const selected = all.find((l) => l.id === selectedId) ?? null;

  const history = useQuery({
    queryKey: ["history", activeId],
    queryFn: () => historyJson<HistoryView>(`/api/history?brandProfileId=${encodeURIComponent(activeId!)}`),
    enabled: enabled && tab === "history",
    refetchInterval: (query) => historyRefetchInterval(query.state.data),
  });
  const reimport = useMutation({
    mutationFn: () => historyJson("/api/history/import", "POST", { brandProfileId: activeId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["history", activeId] }),
    onError: (e) => showToast(e instanceof Error ? e.message : "가져오지 못했어요."),
  });

  const run = async (op: Promise<void>, ok: string) => {
    try {
      await op;
      showToast(ok);
      await qc.invalidateQueries({ queryKey: ["learnings", activeId] });
    } catch (e) {
      showToast(e instanceof Error ? e.message : "저장하지 못했어요.");
    }
  };

  const pickTab = (t: Tab) => {
    setTab(t);
    setSelectedId(null);
  };

  return (
    <div className="px-12 py-9 pb-16 max-w-[1400px] w-full mx-auto flex flex-col gap-6" data-screen-label="광고 노하우">
      <div>
        <span className="font-semibold text-[11px] leading-[1.45] tracking-[0.04em] uppercase text-[var(--w-fg-neutral)]">
          {brandName ?? "브랜드"}
        </span>
        <h1 className="m-0 mt-1 font-bold text-[28px] leading-[1.25] text-[var(--w-fg-strong)]">광고 노하우</h1>
        <p className="font-medium text-[14px] leading-[1.5] text-[var(--w-fg-neutral)] mt-1.5 mb-0">
          판정이 끝난 실험에서 배운 것이에요. 확정한 것만 다음 실험을 만들 때 써요.
        </p>
      </div>

      <div className="flex gap-2 flex-wrap" role="tablist">
        {TABS.map((t) => (
          <Button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            variant={tab === t.key ? "primary" : "secondary"}
            type="button"
            onClick={() => pickTab(t.key)}
          >
            {t.label}
            {t.key !== "history" && ` ${all.filter((l) => l.status === t.key).length}`}
          </Button>
        ))}
      </div>

      {tab !== "history" && (
        <div className="flex gap-2 flex-wrap items-center">
          <label className="sr-only" htmlFor="f-axis">바꾼 요소</label>
          <select id="f-axis" className={SELECT} value={filters.axis} onChange={(e) => setFilters({ ...filters, axis: e.target.value as Filters["axis"] })}>
            <option value="all">바꾼 요소 전체</option>
            <option value="headline">헤드라인</option>
            <option value="primary_text">본문</option>
          </select>
          <label className="sr-only" htmlFor="f-result">결과</label>
          <select id="f-result" className={SELECT} value={filters.result} onChange={(e) => setFilters({ ...filters, result: e.target.value as Filters["result"] })}>
            <option value="all">결과 전체</option>
            <option value="won">이김</option>
            <option value="no_difference">차이 없음</option>
            <option value="unjudgeable">판정 불가</option>
          </select>
          <label className="sr-only" htmlFor="f-period">기간</label>
          <select id="f-period" className={SELECT} value={filters.period} onChange={(e) => setFilters({ ...filters, period: e.target.value as Filters["period"] })}>
            <option value="all">기간 전체</option>
            <option value="30">최근 30일</option>
            <option value="90">최근 90일</option>
            <option value="365">최근 1년</option>
          </select>
        </div>
      )}

      {session?.browseMode ? (
        <Card className="py-8 px-6 font-medium text-[13px] text-[var(--w-fg-neutral)]">둘러보기에서는 배운 것을 저장하지 않아요.</Card>
      ) : tab === "history" ? (
        <div className="flex flex-col gap-3">
          <p className="m-0 font-medium text-[13px] text-[var(--w-fg-neutral)]">
            지난 광고는 참고용이에요. 브랜드 지식이 되지 않고, 첫 실험의 가설 후보로만 써요.
          </p>
          <PastAdsPanel
            history={history.data}
            isLoading={history.isLoading}
            importing={reimport.isPending}
            onImport={() => reimport.mutate()}
            openExperiment
          />
        </div>
      ) : q.isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : q.isError ? (
        <Card className="py-8 px-6 font-medium text-[13px] text-[var(--w-fg-neutral)]">
          배운 것을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.
        </Card>
      ) : (
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          <div className="flex-1 min-w-0 w-full">
            {list.length === 0 ? (
              <Card className="py-10 px-6 flex flex-col items-center gap-3 text-center">
                <span className="font-medium text-[14px] text-[var(--w-fg-neutral)]">
                  {all.length === 0
                    ? "아직 판정이 끝난 실험이 없어요. 첫 실험을 시작해 보세요."
                    : "고른 조건에 맞는 기록이 없어요. 거르기를 바꿔 보세요."}
                </span>
                {all.length === 0 && (
                  <Link href="/ab-tests/new">
                    <Button variant="primary" type="button">실험 만들기</Button>
                  </Link>
                )}
              </Card>
            ) : (
              <div className="flex flex-col gap-3">
                {list.map((l) => {
                  const r = RESULT[l.result];
                  const diff = ctrDiff(l);
                  const stale = l.status === "draft" && openedAt - Date.parse(l.createdAt) > STALE_MS;
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => setSelectedId(l.id)}
                      aria-pressed={selectedId === l.id}
                      className={`text-left rounded-xl border p-5 flex flex-col gap-2 bg-[var(--w-bg-elevated)] cursor-pointer ${selectedId === l.id ? "border-[var(--w-primary-normal)]" : "border-[var(--w-line-normal)]"}`}
                    >
                      <span className="flex items-center gap-2 flex-wrap">
                        <Chip variant={r.variant}>{r.label}</Chip>
                        <Chip variant="neutral">{l.axis === "primary_text" ? "본문" : "헤드라인"}</Chip>
                        {stale && <Chip variant="warn">오래됨</Chip>}
                        <span className="ml-auto font-medium text-[12px] text-[var(--w-fg-neutral)]">{new Date(l.createdAt).toLocaleDateString("ko-KR")}</span>
                      </span>
                      <span className="font-medium text-[15px] leading-[1.6] text-[var(--w-fg-strong)]">{l.sentence}</span>
                      <span className="font-medium text-[12px] text-[var(--w-fg-neutral)]">
                        {diff != null && `클릭률 차이 ${diff}%p · `}소재에 {l.usedCount ?? 0}번 쓰였어요
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          {selected && (
            <LearningDetailPanel
              key={selected.id}
              l={selected}
              others={otherRecordsOfSameElement(all, selected)}
              canDecide={canDecide}
              onClose={() => setSelectedId(null)}
              onOpenOther={(id) => setSelectedId(id)}
              onSave={(sentence) => run(send(`/api/learnings/${selected.id}/sentence`, "PUT", { sentence }), "문장을 고쳤어요")}
              onConfirm={() => run(send(`/api/learnings/${selected.id}/confirm`, "POST"), "확정했어요. 다음 실험부터 써요")}
              onArchive={(reason) => run(send(`/api/learnings/${selected.id}/archive`, "POST", { reason }), "보관했어요")}
            />
          )}
        </div>
      )}
    </div>
  );
}
