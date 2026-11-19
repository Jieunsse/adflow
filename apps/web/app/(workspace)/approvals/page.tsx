"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Icon from "@shared/ui/Icon";
import { Button } from "@shared/ui/Button";
import { Card } from "@shared/ui/Card";
import { Chip, type ChipVariant } from "@shared/ui/Chip";
import { Skeleton } from "@shared/ui/Skeleton";
import { EmptyState } from "@shared/ui/primitives";
import { ErrorState } from "@shared/ui/ErrorState";
import { cn } from "@shared/lib/cn";
import { campaignKeys, fetchCampaigns } from "@entities/campaign/api";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { tournamentClient } from "@entities/ab-test/tournament/client";
import { creativeKeys, fetchApprovals, type ApprovalEntry } from "@entities/ab-test/tournament/creative-api";
import { ApprovalDetail } from "@widgets/creative-review/ApprovalDetail";
import { useToast } from "@shared/ui/Toast";
import type { CampaignSummary, CampaignIssueReason } from "@/lib/meta-ads";

type ApprovalsFilter = "all" | "review" | "issue";

const FILTER_LABEL: Record<ApprovalsFilter, string> = {
  all: "전체",
  review: "검토 중",
  issue: "이슈",
};

function sortPending(a: CampaignSummary, b: CampaignSummary): number {
  if (a.status !== b.status) return a.status === "issue" ? -1 : 1;
  const ta = a.startDate ? Date.parse(a.startDate) : 0;
  const tb = b.startDate ? Date.parse(b.startDate) : 0;
  return tb - ta;
}

const TH = "text-left px-[14px] py-3 font-semibold text-[11px] leading-none tracking-[0.06em] uppercase text-[var(--w-fg-neutral)] border-b border-[var(--w-line-alternative)] bg-[var(--w-bg-alternative)]";
const TD = "px-[14px] py-[14px] border-b border-[var(--w-line-alternative)] font-medium text-[13px] leading-[1.4] text-[var(--w-fg-strong)] align-middle group-hover:bg-[var(--w-bg-neutral)]";

function MetaReviewTab() {
  const router = useRouter();
  const [filter, setFilter] = useState<ApprovalsFilter>("all");
  const [openReason, setOpenReason] = useState<{ campaignName: string; reason: CampaignIssueReason } | null>(null);

  const q = useQuery({ queryKey: campaignKeys.list("all"), queryFn: () => fetchCampaigns("all") });
  const all = q.data ?? [];
  const isUnauthorized = (q.error as { code?: number } | null)?.code === 401;

  const pending = useMemo(() => all.filter((c) => c.status === "review" || c.status === "issue"), [all]);
  const counts = useMemo(() => ({
    all: pending.length,
    review: pending.filter((c) => c.status === "review").length,
    issue: pending.filter((c) => c.status === "issue").length,
  }), [pending]);

  const filtered = useMemo(() => {
    const list = filter === "all" ? pending : pending.filter((c) => c.status === filter);
    return [...list].sort(sortPending);
  }, [pending, filter]);

  const goDetail = (id: string) => router.push(`/campaigns/${id}`);

  return (
    <div className="flex flex-col gap-4">
      {isUnauthorized ? (
        <ErrorState
          icon="link"
          title="광고 계정을 먼저 연결해주세요"
          reason="Meta 광고 계정과 페이지를 연결해야 심사 현황을 불러올 수 있어요."
          ctaLabel="계정 연결로 가기"
          onAction={() => router.push("/setup")}
        />
      ) : q.isError ? (
        <ErrorState
          title="심사 현황을 불러오지 못했어요"
          reason={q.error instanceof Error ? q.error.message : "잠시 후 다시 시도해 주세요"}
          ctaLabel="다시 시도"
          onAction={() => q.refetch()}
        />
      ) : (
        <>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 14 }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {(Object.keys(FILTER_LABEL) as ApprovalsFilter[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={cn(
                    "inline-flex items-center gap-1.5 py-[7px] px-3 rounded-full border font-semibold text-[13px] leading-none cursor-pointer transition-[background,color,border-color] duration-[120ms]",
                    filter === k
                      ? "bg-[var(--w-fg-strong)] text-[var(--w-bg-elevated)] border-[var(--w-fg-strong)] hover:bg-[var(--w-fg-neutral)] hover:border-[var(--w-fg-neutral)]"
                      : "bg-[var(--w-bg-elevated)] text-[var(--w-fg-strong)] border-[var(--w-line-normal)] hover:bg-[var(--w-bg-neutral)]"
                  )}
                >
                  {FILTER_LABEL[k]} <span style={{ color: filter === k ? "inherit" : "var(--w-fg-alternative)", marginLeft: 4 }}>{counts[k]}</span>
                </button>
              ))}
            </div>
          </div>

          {q.isLoading ? (
            <TableSkeleton />
          ) : pending.length === 0 ? (
            <EmptyState
              icon={<Icon name="check" size={26} />}
              title="대기 중인 캠페인이 없어요"
              desc="심사가 끝났거나 아직 검토 대상이 없어요. 새 캠페인을 만들면 여기서 진행 상황을 추적할 수 있어요."
              action={<Button variant="primary" type="button" onClick={() => router.push("/create")}><Icon name="plus" size={14} /> 새 캠페인 만들기</Button>}
            />
          ) : filtered.length === 0 ? (
            <Card className="py-10 px-8 text-center text-[var(--w-fg-neutral)] font-medium text-[13px] leading-[1.5]">
              조건에 맞는 캠페인이 없어요. 필터를 바꿔 보세요.
            </Card>
          ) : (
            <Card className="p-0 overflow-hidden">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th className={TH}>캠페인</th>
                    <th className={TH} style={{ width: 100, textAlign: "center" }}>목표</th>
                    <th className={TH} style={{ width: 110, textAlign: "center" }}>상태</th>
                    <th className={TH} style={{ minWidth: 240 }}>사유</th>
                    <th className={TH} style={{ width: 120, textAlign: "center" }}>시작일</th>
                    <th className={TH} style={{ width: 44 }} />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((c) => (
                    <tr key={c.id} className="group cursor-pointer" onClick={() => goDetail(c.id)}>
                      <td className={TD}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ font: "600 13.5px/1.35 var(--w-font-sans)", color: "var(--w-fg-strong)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.headline}</div>
                        </div>
                      </td>
                      <td className={TD} style={{ textAlign: "center" }}>
                        <ObjectiveChip goal={c.goal} objective={c.objective} />
                      </td>
                      <td className={TD} style={{ textAlign: "center" }}>
                        <StatusChip status={c.status} />
                      </td>
                      <td className={TD}>
                        <ReasonCell
                          status={c.status}
                          reason={c.issueReason}
                          onOpen={() => c.issueReason && setOpenReason({ campaignName: c.headline, reason: c.issueReason })}
                        />
                      </td>
                      <td className={TD} style={{ textAlign: "center", font: "500 12.5px/1 var(--w-font-sans)", color: "var(--w-fg-strong)" }}>
                        {c.startDate ?? "—"}
                      </td>
                      <td className={TD} style={{ color: "var(--w-fg-alternative)" }}>
                        <Icon name="arrow-right" size={14} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </>
      )}

      {openReason && (
        <IssueReasonModal
          campaignName={openReason.campaignName}
          reason={openReason.reason}
          onClose={() => setOpenReason(null)}
        />
      )}
    </div>
  );
}

function ReasonCell({ status, reason, onOpen }: { status: string; reason: CampaignIssueReason | null; onOpen: () => void }) {
  if (status === "review") {
    return <span style={{ font: "500 12.5px/1.4 var(--w-font-sans)", color: "var(--w-fg-alternative)" }}>심사 진행 중</span>;
  }
  if (!reason) {
    return <span style={{ font: "500 12.5px/1.4 var(--w-font-sans)", color: "var(--w-fg-alternative)" }}>사유 정보 없음</span>;
  }
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
      <span
        style={{ font: "500 12.5px/1.4 var(--w-font-sans)", color: "var(--w-fg-strong)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0, flex: 1 }}
        title={reason.summary}
      >
        {reason.summary}
      </span>
      <Button
        variant="ghost"
        size="sm"
        type="button"
        onClick={(e) => { e.stopPropagation(); onOpen(); }}
        style={{ flex: "0 0 auto" }}
      >
        자세히
      </Button>
    </div>
  );
}

function StatusChip({ status }: { status: string }) {
  const def: Record<string, { label: string; variant: ChipVariant }> = {
    review: { label: "검토 중", variant: "review" },
    issue: { label: "이슈", variant: "issue" },
  };
  const d = def[status] ?? { label: status, variant: "neutral" as ChipVariant };
  return <Chip variant={d.variant} dot>{d.label}</Chip>;
}

const OBJECTIVE_VARIANT: Record<string, ChipVariant> = {
  OUTCOME_TRAFFIC: "obj-traffic",
  LINK_CLICKS: "obj-traffic",
  OUTCOME_SALES: "obj-conversion",
  CONVERSIONS: "obj-conversion",
  OUTCOME_AWARENESS: "obj-awareness",
  REACH: "obj-awareness",
  OUTCOME_LEADS: "obj-leads",
  OUTCOME_ENGAGEMENT: "obj-engagement",
  OUTCOME_APP_PROMOTION: "obj-install",
};

function ObjectiveChip({ goal, objective }: { goal: string; objective: string }) {
  const variant = OBJECTIVE_VARIANT[objective] ?? "neutral";
  return <Chip variant={variant}>{goal}</Chip>;
}

function IssueReasonModal({ campaignName, reason, onClose }: { campaignName: string; reason: CampaignIssueReason; onClose: () => void }) {
  const showFullMessage = reason.message && reason.message !== reason.summary;
  return (
    <div className="fixed inset-0 z-[100] bg-[rgba(15,17,21,0.45)] dark:bg-[rgba(0,0,0,0.6)] grid place-items-center p-10 animate-[fadeIn_120ms_ease]" onClick={onClose}>
      <div
        className="bg-[var(--w-bg-elevated)] border border-[var(--w-line-alternative)] rounded-2xl shadow-[0_30px_80px_rgba(0,0,0,0.20)] max-w-[90vw] max-h-[90vh] overflow-auto animate-[popIn_140ms_ease]"
        style={{ width: 520 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ padding: "26px 26px 8px" }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: "rgba(255,66,66,0.10)", color: "var(--w-status-negative)", display: "grid", placeItems: "center", marginBottom: 14 }}>
            <Icon name="warn" size={20} />
          </div>
          <h3 style={{ font: "700 17px/1.35 var(--w-font-display)", color: "var(--w-fg-strong)", letterSpacing: "-0.01em", margin: 0 }}>
            게재 거부 사유
          </h3>
          <div style={{ font: "500 12px/1 var(--w-font-mono)", color: "var(--w-fg-alternative)", marginTop: 6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {campaignName}
          </div>
          <div style={{ font: "600 14px/1.5 var(--w-font-sans)", color: "var(--w-fg-strong)", margin: "16px 0 0" }}>
            {reason.summary}
          </div>
          {showFullMessage && (
            <div style={{ font: "500 13px/1.6 var(--w-font-sans)", color: "var(--w-fg-neutral)", margin: "10px 0 0", whiteSpace: "pre-wrap" }}>
              {reason.message}
            </div>
          )}
        </div>
        <div className="flex gap-2 justify-end px-6 py-[18px] border-t border-[var(--w-line-alternative)] mt-5">
          <Button variant="primary" type="button" onClick={onClose}>닫기</Button>
        </div>
      </div>
    </div>
  );
}

function TableSkeleton() {
  return (
    <Card className="p-0 overflow-hidden">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={TH}>캠페인</th>
            <th className={TH} style={{ width: 100, textAlign: "center" }}>목표</th>
            <th className={TH} style={{ width: 110, textAlign: "center" }}>상태</th>
            <th className={TH} style={{ minWidth: 240 }}>사유</th>
            <th className={TH} style={{ width: 120, textAlign: "center" }}>시작일</th>
            <th className={TH} style={{ width: 44 }} />
          </tr>
        </thead>
        <tbody>
          {[0, 1, 2, 3].map((i) => (
            <tr key={i}>
              <td className={TD}><div style={{ flex: 1 }}><Skeleton className="h-[14px] w-[60%]" /></div></td>
              <td className={TD}><Skeleton className="h-[22px] w-[60px] rounded-full mx-auto" /></td>
              <td className={TD}><Skeleton className="h-[22px] w-[70px] rounded-full mx-auto" /></td>
              <td className={TD}><Skeleton className="h-[14px] w-[70%]" /></td>
              <td className={TD}><Skeleton className="h-[14px] w-[70px] mx-auto" /></td>
              <td className={TD} />
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}


/* ─── 광고 승인 대기 (기능 7-1) — 탭 넷과 담당 브랜드 거름 ─────────────────────── */

type Tab = "approve" | "review" | "mine" | "meta";

const TAB_LABEL: Record<Tab, string> = {
  approve: "승인할 것",
  review: "검수할 것",
  mine: "내가 요청한 것",
  meta: "Meta 검토",
};

const won = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}원`;
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString("ko-KR") : "—");

export default function ApprovalsPage() {
  return (
    <Suspense fallback={null}>
      <ApprovalsScreen />
    </Suspense>
  );
}

function ApprovalsScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const { data: session } = useSession();
  const browseMode = !!session?.browseMode;
  const scope = params.get("scope") === "mine" ? "mine" : "all";
  const [tab, setTab] = useState<Tab>("approve");

  const q = useQuery({
    queryKey: creativeKeys.approvals(scope),
    queryFn: () => fetchApprovals(scope),
    enabled: !!session && !browseMode,
  });
  const lists = q.data;
  const counts: Record<Tab, number | null> = {
    approve: lists?.toApprove.length ?? 0,
    review: lists?.toReview.length ?? 0,
    mine: lists?.mine.length ?? 0,
    meta: null,
  };
  // 검수할 것은 검수할 수 있는 사람에게만 보인다 (기능 2-2)
  const tabs = (Object.keys(TAB_LABEL) as Tab[]).filter((t) => t !== "review" || (lists?.toReview.length ?? 0) > 0);

  const setScope = (next: "mine" | "all") => router.replace(next === "mine" ? "/approvals?scope=mine" : "/approvals");

  return (
    <div className="px-12 py-9 pb-16 max-w-[1280px] w-full mx-auto flex flex-col gap-6" data-screen-label="광고 승인 대기">
      <div className="flex justify-between items-end gap-6">
        <div>
          <span className="font-semibold text-[11px] leading-[1.45] tracking-[0.04em] uppercase text-[var(--w-fg-neutral)]">광고 승인 대기</span>
          <h1 className="m-0 font-bold text-[28px] leading-[1.25] tracking-[-0.024em] text-[var(--w-fg-strong)]" style={{ marginTop: 4 }}>광고 승인 대기</h1>
          <p className="font-medium text-[14px] leading-[1.5] tracking-[0.004em] text-[var(--w-fg-neutral)] mt-1.5 mb-0">게재 요청을 확인해서 승인하거나 반려하고, Meta 검토 상태도 한곳에서 봐요.</p>
        </div>
        <div className="inline-flex gap-1.5" role="group" aria-label="브랜드 범위">
          {(["all", "mine"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={scope === s}
              onClick={() => setScope(s)}
              className={cn(
                "h-8 px-3 rounded-full border text-[13px] font-semibold cursor-pointer",
                scope === s ? "bg-[var(--w-fg-strong)] text-[var(--w-bg-elevated)] border-[var(--w-fg-strong)]" : "bg-[var(--w-bg-elevated)] text-[var(--w-fg-strong)] border-[var(--w-line-normal)]",
              )}
            >
              {s === "mine" ? "내 담당 브랜드" : "전체 브랜드"}
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-1.5 flex-wrap" role="tablist">
        {tabs.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cn(
              "inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border text-[14px] font-semibold cursor-pointer",
              tab === k ? "bg-[var(--w-primary-soft)] text-[var(--w-primary-press)] border-[var(--w-primary-normal)]" : "bg-[var(--w-bg-elevated)] text-[var(--w-fg-strong)] border-[var(--w-line-normal)]",
            )}
          >
            {TAB_LABEL[k]}
            {counts[k] !== null && counts[k]! > 0 && <Chip variant="neutral" size="sm">{counts[k]}</Chip>}
          </button>
        ))}
      </div>

      {tab === "meta" ? (
        <MetaReviewTab />
      ) : browseMode ? (
        <Card className="py-8 px-6 text-center font-medium text-[13px] text-[var(--w-fg-neutral)]">둘러보기에서는 게재 요청이 없어요. 광고 계정을 연결하면 여기서 승인해요.</Card>
      ) : q.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : q.isError ? (
        <ErrorState title="목록을 불러오지 못했어요" reason={q.error instanceof Error ? q.error.message : "잠시 뒤 다시 해 주세요."} onAction={() => q.refetch()} />
      ) : tab === "approve" ? (
        <ApproveTab entries={lists?.toApprove ?? []} onChanged={() => q.refetch()} />
      ) : tab === "review" ? (
        <EntryList entries={lists?.toReview ?? []} empty="검수를 기다리는 소재가 없어요." right={(e) => `${e.tournament.creativeRequestedBy ?? "팀원"} 요청`} href={(e) => `/ab-tests/${e.tournament.id}/creative`} />
      ) : (
        <EntryList entries={lists?.mine ?? []} empty="내가 요청한 게재 요청이 없어요." right={(e) => REQUEST_STATUS[e.tournament.launchRequest?.status ?? ""] ?? ""} href={(e) => `/ab-tests/${e.tournament.id}`} />
      )}
    </div>
  );
}

const REQUEST_STATUS: Record<string, string> = {
  pending: "승인 대기",
  rejected: "반려됨",
  failed: "Meta에 올리지 못했어요",
};

function EntryList({ entries, empty, right, href }: {
  entries: ApprovalEntry[];
  empty: string;
  right: (e: ApprovalEntry) => string;
  href: (e: ApprovalEntry) => string;
}) {
  if (entries.length === 0) return <Card className="py-8 px-6 font-medium text-[13px] text-[var(--w-fg-neutral)]">{empty}</Card>;
  return (
    <Card className="divide-y divide-[var(--w-line-normal)] p-0">
      {entries.map((e) => (
        <Link key={e.tournament.id} href={href(e)} className="flex items-center justify-between gap-4 py-3.5 px-5 hover:bg-[var(--w-bg-alternative)] no-underline">
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="font-semibold text-[14px] text-[var(--w-fg-strong)]">{e.brandName ? `${e.brandName} · ` : ""}{e.tournament.productName}</span>
            <span className="font-medium text-[12px] text-[var(--w-fg-neutral)]">{when(e.tournament.launchRequest?.requestedAt)}</span>
          </div>
          <span className="font-semibold text-[13px] text-[var(--w-fg-strong)]">{right(e)}</span>
        </Link>
      ))}
    </Card>
  );
}

// 승인할 것: 왼쪽 목록, 오른쪽 승인 상세 (기능 7-2). 승인·반려는 이 화면에서 한다.
function ApproveTab({ entries, onChanged }: { entries: ApprovalEntry[]; onChanged: () => void }) {
  const showToast = useToast();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const current = entries.find((e) => e.tournament.id === selected) ?? entries[0];
  const client = tournamentClient(false);

  const act = async (op: Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await op;
      showToast(ok);
      await qc.invalidateQueries({ queryKey: ["experiment", "approvals"] });
      onChanged();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "처리하지 못했어요. 잠시 뒤 다시 해 주세요.");
    } finally {
      setBusy(false);
    }
  };

  if (entries.length === 0) {
    return <Card className="py-8 px-6 font-medium text-[13px] text-[var(--w-fg-neutral)]">승인을 기다리는 게재 요청이 없어요.</Card>;
  }
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_480px] gap-5 items-start">
      <Card className="p-0 overflow-hidden">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={TH}>브랜드</th>
              <th className={TH}>실험</th>
              <th className={TH}>요청한 사람</th>
              <th className={TH}>요청 시각</th>
              <th className={TH} style={{ textAlign: "right" }}>예상 총비용</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr
                key={e.tournament.id}
                className={cn("group cursor-pointer", current?.tournament.id === e.tournament.id && "bg-[var(--w-primary-soft)]")}
                onClick={() => setSelected(e.tournament.id)}
              >
                <td className={TD}>{e.brandName || "—"}</td>
                <td className={TD}>{e.tournament.productName}</td>
                <td className={TD}>{e.tournament.launchRequest?.requestedBy ?? "—"}</td>
                <td className={TD}>{when(e.tournament.launchRequest?.requestedAt)}</td>
                <td className={TD} style={{ textAlign: "right" }}>{won(e.estimatedTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {current && (
        <Card className="p-5 lg:sticky lg:top-6">
          <ApprovalDetail
            key={current.tournament.id}
            entry={current}
            busy={busy}
            onApprove={() => act(client.approveLaunch(current.tournament.id), "승인했어요. Meta 검토가 끝나면 광고가 나가요")}
            onReject={(reason) => act(client.rejectLaunch(current.tournament.id, reason), "반려했어요")}
          />
        </Card>
      )}
    </div>
  );
}
