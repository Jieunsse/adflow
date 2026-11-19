"use client";

// ADR-032/033 — A/B 토너먼트(흐름2) 상세. lib/demo 엔진을 승격한 실제 라우트. 현재 Browse Mode 시연 전용.
// journey 청사진(사람 의사결정 체인): setup → champion-review → [challenger-decision → live → result]×N → done.
// 결정 지점 🧑(DecisionBanner) = 발표자가 직접 누르며 설명, 자동 단계 🤖(AutoBanner) = 엔진이 판정·승격.
// 시간 경과(라이브 결산)는 하단 PresenterTournamentBar(+7일)가 구동한다.

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import Icon from "@shared/ui/Icon";
import { Button } from "@shared/ui/Button";
import { Card } from "@shared/ui/Card";
import { Chip } from "@shared/ui/Chip";
import { IgPostPreview } from "@shared/ui/IgPostPreview";
import { useToast } from "@shared/ui/Toast";
import {
  roundAdKpis,
  deriveAxis,
  deriveBeat,
  AXIS_LABEL,
  MIN_ROUND_DAYS,
  TOURNAMENT_CHANGE_EVENT,
  type Tournament,
  type TourVariant,
  type TourRound,
  type TourAxis,
  type Hypothesis,
} from "@entities/ab-test/tournament/tournament";
import { leverLabel } from "@entities/ab-test/tournament/lever";
import {
  VERDICT_META,
  RATIONALE_SOURCE_LABEL,
  HypothesisDetailRow,
  latestResolvedByLever,
  verdictCounts,
} from "@entities/ab-test/tournament/ui/ledger-view";
import Link from "next/link";
import { tournamentClient } from "@entities/ab-test/tournament/client";
import { creativeKeys, fetchApprovals, fetchLaunchCheck } from "@entities/ab-test/tournament/creative-api";
import { ApprovalDetail, FailureNotice } from "@widgets/creative-review/ApprovalDetail";
import { useQuery } from "@tanstack/react-query";
import { buildRoundReport, type AdReport, type RoundReport } from "@entities/ab-test/tournament/report";
import {
  tourMetricSpec,
  formatPrimary,
  primaryDelta,
  primaryMetricValue,
  type TourMetricSpec,
} from "@entities/ab-test/tournament/objective-metric";
import PresenterTournamentBar from "@widgets/presenter-fast-forward/tournament";
import { DecisionResultBand, ExperimentInfo, StopBand, UnjudgeableBand } from "@widgets/experiment-bands";

// ADR-054 — 비트는 엔진 deriveBeat 단일 소스 (완전 무인 / 예산 소진만 사람).

// 라운드 경과일 — 실 게재 라운드는 launchedAt 기준(UTC 차분), 미게재면 0.
function elapsedDays(round: TourRound): number {
  if (!round.launchedAt) return 0;
  const start = Date.parse(round.launchedAt);
  if (Number.isNaN(start)) return 0;
  return Math.max(0, Math.floor((Date.now() - start) / 86400000));
}

// 누적 실적 — 데모: settled adKpis + running 즉석 산출(시드). 실: settled adKpis 실측만, running 은 결산 전이라 제외.
function tournamentTotals(t: Tournament, isReal: boolean): { spend: number; days: number } {
  let spend = 0;
  let days = 0;
  for (const r of t.rounds) {
    if (isReal) {
      if (r.adKpis) spend += r.adKpis[0].spend + r.adKpis[1].spend;
      days += r.status === "settled" ? MIN_ROUND_DAYS : elapsedDays(r);
    } else {
      days += Math.max(0, r.fastForwardDays);
      const k = r.status === "settled" ? r.adKpis : r.fastForwardDays > 0 ? roundAdKpis(r, t.championCtr, t.dailyBudget, undefined, t.objective) : undefined;
      if (k) spend += k[0].spend + k[1].spend;
    }
  }
  return { spend, days };
}

const krw = (n: number) => `₩${n.toLocaleString("ko-KR")}`;

// ADR-044 — 가설 verdict 표시. 입증=positive / 반증=warning / 미결=neutral.
export default function AbTournamentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: session } = useSession();
  const browseMode = !!session?.browseMode;
  const isReal = !browseMode;
  const showToast = useToast();
  const client = useMemo(() => tournamentClient(browseMode), [browseMode]);

  const [t, setT] = useState<Tournament | null>(null);
  const [ledger, setLedger] = useState<Hypothesis[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const reload = () => {
      client.get(id).then((next) => {
        if (!alive) return;
        setT(next);
        setLoading(false);
      });
      // ADR-047 학습 노트 — 데모=localStorage 투영, 실=brand-scoped 서버 투영. 본문 렌더를 막지 않게 별도 페치.
      client.getLedger(id).then((l) => { if (alive) setLedger(l); }).catch(() => {});
    };
    reload();
    if (browseMode) {
      // 데모 — localStorage 변경 이벤트로 즉시 반영.
      window.addEventListener(TOURNAMENT_CHANGE_EVENT, reload);
      return () => {
        alive = false;
        window.removeEventListener(TOURNAMENT_CHANGE_EVENT, reload);
      };
    }
    // 실 — 서버 cron 이 라운드를 결산·진행하므로 주기 폴링으로 최신화(라이브 대기 상태 동기화).
    const iv = setInterval(reload, 30000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [id, browseMode, client]);

  // mutation 헬퍼 — busy 토글 + 최신 스냅샷 반영 + 토스트/에러 처리. 데모·실 공통.
  const act = async (op: Promise<Tournament | null>, okMsg?: string) => {
    setBusy(true);
    try {
      const next = await op;
      if (next) setT(next);
      if (okMsg) showToast(okMsg);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "처리 중 문제가 발생했어요");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="px-12 py-9 max-w-[760px] mx-auto">
        <Card className="py-12 px-8 flex flex-col items-center gap-3 text-center">
          <div className="rounded-full border-[2.4px] border-[var(--w-line-normal)] border-t-[var(--w-primary-normal)] animate-[spin_0.85s_linear_infinite] w-7 h-7" />
          <div className="font-semibold text-[14px] text-[var(--w-fg-neutral)]">불러오는 중…</div>
        </Card>
      </div>
    );
  }

  if (!t) {
    return (
      <div className="px-12 py-9 max-w-[760px] mx-auto">
        <Card className="py-12 px-8 flex flex-col items-center gap-3 text-center">
          <div className="font-bold text-[17px] text-[var(--w-fg-strong)]">토너먼트를 찾을 수 없어요</div>
          <div className="font-medium text-[13px] text-[var(--w-fg-neutral)]">초기화되었거나 아직 시작하지 않았어요.</div>
          <Button variant="primary" type="button" className="mt-2" onClick={() => router.push("/ab-tests/new")}>새 토너먼트 시작</Button>
        </Card>
      </div>
    );
  }

  const beat = deriveBeat(t);
  const launchFailed = t.launchRequest?.status === "failed";
  const spec = tourMetricSpec(t.objective);
  const settledRounds = t.rounds.filter((r) => r.status === "settled");
  const lastSettled = settledRounds.at(-1) ?? null;
  const totals = tournamentTotals(t, isReal);
  const startCtr = t.rounds[0]?.verdict?.ctrA ?? t.championCtr;
  // 개선폭 — rate 는 높을수록·cpm 은 낮을수록 우세라 방향을 spec 으로 보정.
  const liftPct = startCtr > 0 ? (primaryDelta(spec, t.championCtr, startCtr) / startCtr) * 100 : 0;
  const promotionNote =
    settledRounds.length === 0 && t.championSource === "existing"
      ? `기존 광고 〈${t.championSourceName ?? "—"}〉에서 시작`
      : undefined;
  // VS 상단 — 결정 대기 챌린저(pending) 또는 게재 중 라운드의 챌린저가 있으면 챔피언과 나란히 비교.
  const runningRound = t.rounds.find((r) => r.status === "running");
  const activeChallenger = t.pendingChallenger ?? runningRound?.challenger;
  const challengerAxis = activeChallenger ? deriveAxis(t.champion, activeChallenger) : undefined;
  // 게시중(running 라운드) VS = IG 풀 프리뷰 대신 헤드라인/광고카피 텍스트 비교. 게재 전(pending) 검토 단계는 그대로 IG.
  const liveVs = !t.pendingChallenger && !!runningRound;

  return (
    <div className="px-12 py-9 pb-28 max-w-[860px] w-full mx-auto flex flex-col gap-6" data-screen-label="A/B 토너먼트 상세">
      <button
        type="button"
        onClick={() => router.push("/ab-tests")}
        className="bg-transparent border-none p-0 cursor-pointer inline-flex items-center gap-1.5 font-semibold text-[13px] leading-none text-[var(--w-fg-neutral)] hover:underline"
      >
        <Icon name="arrow-left" size={13} /> A/B 테스트
      </button>

      {/* 헤더 */}
      <div className="flex justify-between items-start gap-6">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Chip
              variant={beat === "winner-handling" ? "paused" : beat === "done" ? "ended" : "live"}
              dot
            >
              {beat === "done"
                ? "완료"
                : beat === "winner-handling"
                  ? "위너 처리 대기"
                  : beat === "auto-running"
                    ? "🤖 자동 진행 중"
                    : "진행 중"}
            </Chip>
            <Chip variant="neutral">{settledRounds.length}라운드</Chip>
          </div>
          <h1 className="m-0 font-bold text-[26px] leading-[1.25] tracking-[-0.024em] text-[var(--w-fg-strong)]">{t.productName}</h1>
          <p className="font-medium text-[13px] leading-[1.5] text-[var(--w-fg-neutral)] mt-1 mb-0">
            챔피언-챌린저 토너먼트
          </p>
        </div>
      </div>

      {/* ADR-053 — 게재 실패로 자동 진행이 멈춘 토너먼트. cron 이 한국어 사유를 lastError 에 저장한다. */}
      <StopBand
        t={t}
        busy={busy}
        launchFailed={launchFailed}
        onRetry={() =>
          launchFailed
            // 승인 뒤 전송 실패는 승인 없이 다시 시도한다 (정책서 11.2).
            ? act(client.approveLaunch(t.id), "Meta에 다시 올렸어요")
            : act(client.resume(t.id), t.stopReason ? "실험을 다시 시작했어요" : "자동 진행을 재개했어요 — 다음 라운드 게재를 다시 시도해요")
        }
      />
      <ExperimentInfo t={t} />

      {/* 현황 스트립 */}
      {t.rounds.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3 px-5 rounded-xl bg-[var(--w-bg-elevated)] border border-[var(--w-line-normal)]">
          <StatItem label="누적 지출" value={krw(totals.spend)} />
          <StatItem label="경과" value={`${totals.days}일`} />
        </div>
      )}

      {/* 챔피언 카드 — 챌린저가 있으면 VS 구도 */}
      <ChampionCard champion={t.champion} challenger={activeChallenger} axis={challengerAxis} ctr={t.championCtr} spec={spec} confirmed={!!t.championConfirmed} note={promotionNote} live={liveVs} />

      {/* 비트별 패널 */}
      {beat === "champion-review" && (
        <ChampionReview
          t={t}
          busy={busy}
          onRegenerate={() => act(client.regenerateChampion(t.id))}
          onConfirm={(edited) => act(client.confirmChampion(t.id, edited))}
        />
      )}

      {beat === "auto-running" && t.rounds.some((r) => r.status === "running") &&
        (isReal ? <RealLivePanel t={t} /> : <LivePanel t={t} />)}

      {beat === "auto-running" && !t.rounds.some((r) => r.status === "running") && (
        <AutoBetweenPanel
          t={t}
          lastSettled={lastSettled}
          dailyBudget={t.dailyBudget}
          spec={spec}
          isReal={isReal}
          busy={busy}
          canApprove={session?.role === "팀장" || session?.role === "팀원·게재"}
          onRequest={(aiConfirmed) => act(client.requestLaunch(t.id, aiConfirmed), "게재를 요청했어요. 승인하면 Meta에 올라가요")}
          onApprove={() => act(client.approveLaunch(t.id), "승인했어요. Meta 검토가 끝나면 광고가 나가요")}
          onReject={(reason) => act(client.rejectLaunch(t.id, reason), "반려했어요")}
          onExtend={() => act(client.extendPeriod(t.id), "기간을 3일 늘렸어요. 다시 데이터를 모아요")}
          onRaise={() => act(client.raiseBudget(t.id), "하루 예산과 기간을 늘렸어요. 다시 데이터를 모아요")}
        />
      )}

      {beat === "winner-handling" && (
        <WinnerHandlingPanel
          t={t}
          onPromote={() => router.push(`/create?prefill=tournament:${t.id}`)}
          onRefill={() => act(client.refillEnvelope(t.id), "예산을 리필했어요 — 자동 진행을 재개해요")}
          onArchive={() => act(client.end(t.id), "토너먼트를 마치고 보관했어요")}
        />
      )}

      {beat === "done" && <DonePanel t={t} onCreate={() => router.push(`/create?prefill=tournament:${t.id}`)} />}

      {/* 라운드 기록 — 결산 ≥2 라운드일 때만 (N=1 이면 결산 카드와 완전 중복) */}
      {settledRounds.length >= 2 && (
        <RoundHistory
          rounds={settledRounds}
          dailyBudget={t.dailyBudget}
          spec={spec}
          isReal={isReal}
          summary={`${settledRounds.length}라운드 동안 ${spec.rateLabel} ${formatPrimary(spec, startCtr)} → ${formatPrimary(spec, t.championCtr)}${
            liftPct > 0.5 ? ` · +${liftPct.toFixed(0)}%` : ""
          }`}
        />
      )}

      {/* ADR-044/047 학습 노트 — 데모=localStorage Ledger, 실=tournaments 투영. 양쪽 공통. */}
      <LedgerPanel entries={ledger} brandProfileId={t.brandProfileId} />

      {/* 데모만 발표자 빨리감기 — 실 라운드는 서버 cron 이 결산·진행한다. */}
      {!isReal && <PresenterTournamentBar t={t} />}
    </div>
  );
}

/* ─── live 🤖 (실 유저) — cron 결산 대기 상태 카드 ────────── */

// 실 라운드는 발표자 빨리감기 없이 Meta 가 며칠 게재된다. 결산 전엔 세부 KPI 가 없으므로(폴러가 settle 시 채움)
// 게재 사실·경과·예정만 보여주고, 상세 폴링(30s)이 결산되면 자동으로 SettledResult 로 넘어간다.
function RealLivePanel({ t }: { t: Tournament }) {
  const round = t.rounds.find((r) => r.status === "running")!;
  const days = elapsedDays(round);
  const remain = Math.max(0, MIN_ROUND_DAYS - days);
  return (
    <div className="flex flex-col gap-4">
      <AutoBanner
        title={`라운드 ${round.index} 게재 중 — ${AXIS_LABEL[round.axis]} 비교`}
        desc="실제 Meta 광고로 챔피언(A)·챌린저(B)를 게재하고 있어요. 4일이 지나고 소재마다 노출이 1,000회를 넘으면 자동으로 판정해요. 이기고 있는 쪽은 판정 전까지 보여 주지 않아요."
      />
      <div className="flex items-center gap-2 py-2.5 px-4 rounded-xl bg-[var(--w-bg-elevated)] border border-[var(--w-line-normal)]">
        <Icon name="spinner" size={13} spin />
        <span className="font-semibold text-[12px] text-[var(--w-fg-neutral)]">
          게재 {days}일째 · {waitingText(remain, round.impressionShortfall)}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Card className="p-4">
          <div className="flex items-center gap-1.5 mb-2.5">
            <span style={{ width: 22, height: 22, borderRadius: "50%", background: "var(--w-bg-alternative)", border: "1.5px solid var(--w-line-normal)", color: "var(--w-fg-neutral)", display: "grid", placeItems: "center" }} className="font-bold text-[11px]">A</span>
            <span className="font-semibold text-[13px] text-[var(--w-fg-neutral)]">챔피언</span>
          </div>
          <VariantBody variant={round.champion} only={round.axis} />
        </Card>
        <Card className="p-4" style={{ borderColor: "var(--w-primary-normal)" }}>
          <div className="flex items-center gap-1.5 mb-2.5">
            <span style={{ width: 22, height: 22, borderRadius: "50%", background: "var(--w-primary-soft)", border: "1.5px solid var(--w-primary-normal)", color: "var(--w-primary-press)", display: "grid", placeItems: "center" }} className="font-bold text-[11px]">B</span>
            <span className="font-semibold text-[13px] text-[var(--w-primary-press)]">챌린저</span>
          </div>
          <VariantBody variant={round.challenger} highlight={round.axis} only={round.axis} />
        </Card>
      </div>
    </div>
  );
}

/* ─── 배너 ──────────────────────────────────────────────── */

function DecisionBanner({ title, desc }: { title: string; desc: string }) {
  return (
    <div className="flex items-start gap-3 py-3 px-4 rounded-xl bg-[var(--w-primary-soft)] border border-[var(--w-primary-weak)]">
      <span className="text-[18px] leading-none mt-0.5">🧑</span>
      <div>
        <div className="font-bold text-[14px] leading-[1.4] text-[var(--w-primary-press)]">{title}</div>
        <div className="font-medium text-[13px] leading-[1.5] text-[var(--w-fg-neutral)] mt-0.5">{desc}</div>
      </div>
    </div>
  );
}

function AutoBanner({ title, desc }: { title: string; desc: string }) {
  return (
    <div className="flex items-start gap-3 py-3 px-4 rounded-xl bg-[var(--w-bg-alternative)] border border-[var(--w-line-normal)]">
      <span className="text-[18px] leading-none mt-0.5">🤖</span>
      <div>
        <div className="font-bold text-[14px] leading-[1.4] text-[var(--w-fg-strong)]">{title}</div>
        <div className="font-medium text-[13px] leading-[1.5] text-[var(--w-fg-neutral)] mt-0.5">{desc}</div>
      </div>
    </div>
  );
}

// ADR-044 — 라운드가 검증한 가설 + 근거 + verdict. SettledResult·라운드 기록·이상신호 카드 공용.
function HypothesisBanner({ h }: { h: Hypothesis }) {
  const v = h.verdict ? VERDICT_META[h.verdict] : null;
  return (
    <div className="flex items-start gap-3 py-3 px-4 rounded-xl bg-[var(--w-bg-alternative)] border border-[var(--w-line-normal)]">
      <span className="text-[16px] leading-none mt-0.5">🔬</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <Chip variant="neutral">{leverLabel(h.lever)}</Chip>
          <span className="font-bold text-[13px] leading-[1.4] text-[var(--w-fg-strong)]">{h.statement}</span>
          {v && <Chip variant={v.chip} className="ml-auto">{v.mark} {v.label}{h.effectSize != null && h.verdict === "confirmed" ? ` +${h.effectSize}%` : ""}</Chip>}
        </div>
        <div className="font-medium text-[12px] leading-[1.5] text-[var(--w-fg-neutral)]">
          근거 〈{RATIONALE_SOURCE_LABEL[h.rationaleSource]}〉 · {h.rationale}
        </div>
      </div>
    </div>
  );
}

// ADR-044/050 Hypothesis Ledger 패널 — 이 토너먼트 맥락에서 검증된 가설(입증·반증·미결).
// 정보 과부하를 피해 기본 접힘(요약 칩만) + 펼치면 가설별 "왜"까지. 전체 아카이브는 브랜드 프로필 '학습' 탭.
function LedgerPanel({ entries, brandProfileId }: { entries: Hypothesis[]; brandProfileId: string }) {
  const [open, setOpen] = useState(false);
  const list = latestResolvedByLever(entries);
  if (!list.length) return null;
  const c = verdictCounts(list);
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-3 py-3 px-4 rounded-xl bg-[var(--w-bg-alternative)] border border-[var(--w-line-normal)] text-left hover:border-[var(--w-line-strong)] transition-colors"
      >
        <div className="flex items-baseline gap-2 min-w-0">
          <span className="font-bold text-[14px] text-[var(--w-fg-strong)]">학습 노트</span>
          <span className="font-medium text-[12px] text-[var(--w-fg-neutral)] truncate">브랜드에 누적된 검증 결과</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {c.confirmed > 0 && <Chip variant="live">✓ 입증 {c.confirmed}</Chip>}
          {c.refuted > 0 && <Chip variant="paused">✗ 반증 {c.refuted}</Chip>}
          {c.inconclusive > 0 && <Chip variant="neutral">~ 미결 {c.inconclusive}</Chip>}
          <Icon name="chev-down" size={16} className={open ? "rotate-180 transition-transform" : "transition-transform"} />
        </div>
      </button>
      {open && (
        <div className="mt-2 flex flex-col gap-2">
          <div className="font-medium text-[12px] leading-[1.5] text-[var(--w-fg-neutral)] px-1">
            검증한 가설이 브랜드 지식으로 쌓여요. 다음 가설은 반증된 레버를 피하고 미탐색 레버를 우선해요. 이 학습은 카피를 만들 때 추천 훅에도 반영돼요.
          </div>
          {list.map((h) => (
            <HypothesisDetailRow key={h.id} h={h} />
          ))}
          <Link
            href={`/brand-profile/${brandProfileId}?tab=learning`}
            className="inline-flex items-center gap-1 self-start mt-0.5 px-1 font-semibold text-[12px] text-[var(--w-primary-press)] no-underline hover:underline"
          >
            이 브랜드의 전체 학습 보기 <Icon name="arrow-right" size={13} />
          </Link>
        </div>
      )}
    </div>
  );
}

/* ─── 챔피언 카드 ───────────────────────────────────────── */

function StatItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className="font-medium text-[12px] text-[var(--w-fg-alternative)]">{label}</span>
      <span className="font-bold text-[13px] text-[var(--w-fg-strong)]">{value}</span>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="font-medium text-[11px] text-[var(--w-fg-neutral)]">{label}</span>
      <span className="font-semibold text-[13px] text-[var(--w-fg-strong)]">{value}</span>
    </div>
  );
}

// Browse Mode 시연 광고 계정 — IG 프리뷰 핸들. 실연동 시 연결 IG 계정에서 도출.
const BRAND_HANDLE = "greenroutine_official";

// 변형 하나를 풀 IG 프리뷰로 — VS 컬럼/단독 공용. accent=챌린저(B) 강조, axisLabel=바뀐 축 배지.
// live=게시중 라운드 — 풀 IG 프리뷰 대신 헤드라인/광고카피 텍스트 비교(게재 전 검토 카드와 동일 스타일).
function VsPreviewColumn({ variant, likeCount, label, tag, accent, axisLabel, live, highlight }: {
  variant: TourVariant; likeCount: number; label: string; tag: string; accent?: boolean; axisLabel?: string; live?: boolean; highlight?: TourAxis;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-1.5">
        <span
          style={{ width: 22, height: 22, borderRadius: "50%", background: accent ? "var(--w-primary-soft)" : "var(--w-bg-alternative)", border: `1.5px solid ${accent ? "var(--w-primary-normal)" : "var(--w-line-normal)"}`, color: accent ? "var(--w-primary-press)" : "var(--w-fg-neutral)", display: "grid", placeItems: "center" }}
          className="font-bold text-[11px]"
        >
          {label}
        </span>
        <span className="font-semibold text-[13px]" style={{ color: accent ? "var(--w-primary-press)" : "var(--w-fg-neutral)" }}>{tag}</span>
        {axisLabel && <Chip variant="review" className="ml-auto">{axisLabel} 변경</Chip>}
      </div>
      {live ? (
        <div className={`rounded-xl p-3 border ${accent ? "border-[var(--w-primary-normal)]" : "border-[var(--w-line-normal)]"}`}>
          <VariantBody variant={variant} highlight={highlight} noImage />
        </div>
      ) : (
        <div className={accent ? "rounded-[16px] p-1 -m-1 bg-[var(--w-primary-soft)]" : ""}>
          <IgPostPreview
            imageUrl={variant.imageUrl ?? ""}
            caption={variant.primaryText}
            headline={variant.headline}
            handle={BRAND_HANDLE}
            sponsored
            likeCount={likeCount}
            className="w-full"
          />
        </div>
      )}
    </div>
  );
}

function ChampionCard({ champion, challenger, axis, ctr, spec, confirmed, note, live }: {
  champion: TourVariant; challenger?: TourVariant; axis?: TourAxis; ctr: number; spec: TourMetricSpec; confirmed: boolean; note?: string; live?: boolean;
}) {
  // 좋아요 수는 표시용 — cpm(원 단위)을 곱하면 비현실적이라 비율 지표일 때만 ctr 기반, 아니면 명목값.
  const likeBase = spec.kind === "cpm" ? 1.8 : ctr;
  const likeCount = Math.round(likeBase * 200);
  const vs = !!challenger;
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 mb-3">
        <span style={{ width: 24, height: 24, borderRadius: "50%", background: "var(--w-status-positive-soft)", color: "var(--w-status-positive)", display: "grid", placeItems: "center" }} className="font-bold text-[11px]">
          <Icon name="check-circle" size={15} />
        </span>
        <span className="font-bold text-[13px] text-[var(--w-fg-strong)]">{vs ? "챔피언 vs 챌린저" : "현재 챔피언"}</span>
        <Chip variant="neutral" className="ml-auto">{spec.rateLabel} {formatPrimary(spec, ctr)}</Chip>
        {!confirmed && <Chip variant="review">검토 대기</Chip>}
      </div>
      {note && (
        <div className="font-semibold text-[12px] text-[var(--w-status-positive)] -mt-1 mb-2.5">↑ {note}</div>
      )}
      {vs ? (
        <div className="grid grid-cols-[1fr_auto_1fr] gap-3 items-start">
          <VsPreviewColumn variant={champion} likeCount={likeCount} label="A" tag="챔피언" live={live} />
          <div className="self-center font-bold text-[12px] text-[var(--w-fg-alternative)] py-1.5 px-2.5 rounded-full bg-[var(--w-bg-alternative)] border border-[var(--w-line-normal)]">VS</div>
          <VsPreviewColumn variant={challenger!} likeCount={likeCount} label="B" tag="챌린저" accent axisLabel={axis ? AXIS_LABEL[axis] : undefined} live={live} highlight={axis} />
        </div>
      ) : (
        <div className="flex justify-center">
          <IgPostPreview
            imageUrl={champion.imageUrl ?? ""}
            caption={champion.primaryText}
            headline={champion.headline}
            handle={BRAND_HANDLE}
            sponsored
            likeCount={likeCount}
            className="w-full max-w-[360px]"
          />
        </div>
      )}
    </Card>
  );
}

// 금칙어가 들어간 부분을 빨간 글씨·배경으로 강조 (시연: 무엇이 걸렸는지 카드 안에서 바로 보이게).
function Prohibited({ text, words }: { text: string; words?: string[] }) {
  const hits = (words ?? []).map((w) => w.trim()).filter(Boolean);
  if (!hits.length || !text) return <>{text || "—"}</>;
  const re = new RegExp(`(${hits.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "g");
  return (
    <>
      {text.split(re).map((p, i) =>
        hits.includes(p) ? (
          <span key={i} className="font-bold rounded px-1 mx-0.5" style={{ background: "rgba(229,53,53,0.14)", color: "#d92020" }}>{p}</span>
        ) : (
          p
        ),
      )}
    </>
  );
}

// only 가 주어지면 그 축 한 필드만 노출 (head-to-head 카드는 바뀐 축만, 앵커·검토 카드는 전문).
function VariantBody({ variant, highlight, only, prohibited, noImage }: { variant: TourVariant; highlight?: TourAxis; only?: TourAxis; prohibited?: string[]; noImage?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      {variant.imageUrl && !noImage && (!only || only === "image") && (
        <div className={highlight === "image" ? "rounded-lg p-1 -m-1 bg-[var(--w-primary-soft)]" : ""}>
          <img src={variant.imageUrl} alt="광고 이미지" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 10, border: "1px solid var(--w-line-normal)" }} />
        </div>
      )}
      {(!only || only === "headline") && (
        <div className={highlight === "headline" ? "rounded-lg px-2 py-1 -mx-2 bg-[var(--w-primary-soft)]" : ""}>
          <div className="font-medium text-[11px] text-[var(--w-fg-alternative)] mb-0.5">헤드라인</div>
          <div className="font-semibold text-[15px] leading-[1.4] text-[var(--w-fg-strong)]"><Prohibited text={variant.headline} words={prohibited} /></div>
        </div>
      )}
      {(!only || only === "primary_text") && (
        <div className={highlight === "primary_text" ? "rounded-lg px-2 py-1 -mx-2 bg-[var(--w-primary-soft)]" : ""}>
          <div className="font-medium text-[11px] text-[var(--w-fg-alternative)] mb-0.5">광고 카피</div>
          <div className="font-medium text-[13px] leading-[1.55] text-[var(--w-fg-neutral)]"><Prohibited text={variant.primaryText} words={prohibited} /></div>
        </div>
      )}
    </div>
  );
}

/* ─── champion-review 🧑 ───────────────────────────────── */

function ChampionReview({ t, busy, onRegenerate, onConfirm }: {
  t: Tournament; busy: boolean; onRegenerate: () => void; onConfirm: (edited?: TourVariant) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<TourVariant>(t.champion);

  return (
    <div className="flex flex-col gap-4">
      <DecisionBanner title="출발 챔피언을 검토해주세요" desc="이 광고로 토너먼트를 시작해요. 마음에 들지 않으면 AI 에게 다시 받거나 직접 고칠 수 있어요." />
      {editing ? (
        <VariantEditor
          value={draft}
          onChange={setDraft}
          onCancel={() => { setDraft(t.champion); setEditing(false); }}
          onSave={() => { onConfirm(draft); setEditing(false); }}
          saveLabel="이 광고로 확정"
        />
      ) : (
        <div className="flex gap-2.5">
          <Button variant="secondary" type="button" disabled={busy} onClick={onRegenerate}>
            {busy ? <><Icon name="spinner" size={14} spin /> 생성 중…</> : <><Icon name="sparkles" size={14} /> 다시 생성</>}
          </Button>
          <Button variant="secondary" type="button" disabled={busy} onClick={() => { setDraft(t.champion); setEditing(true); }}>직접 수정</Button>
          <Button variant="primary" type="button" disabled={busy} className="ml-auto" onClick={() => onConfirm()}>
            <Icon name="check" size={14} /> 이 광고로 확정
          </Button>
        </div>
      )}
    </div>
  );
}

/* ─── live 🤖 ───────────────────────────────────────────── */

function LivePanel({ t }: { t: Tournament }) {
  const spec = tourMetricSpec(t.objective);
  const round = t.rounds.find((r) => r.status === "running")!;
  const kpis = roundAdKpis(round, t.championCtr, t.dailyBudget, undefined, t.objective);
  const hasData = round.fastForwardDays > 0;
  const report = buildRoundReport(kpis, { seed: round.campaignId, dailyBudget: t.dailyBudget, days: round.fastForwardDays, objective: t.objective });
  const pa = primaryMetricValue(spec, report.ads[0]);
  const pb = primaryMetricValue(spec, report.ads[1]);

  return (
    <div className="flex flex-col gap-4">
      <AutoBanner
        title={`라운드 ${round.index} 게재 중 — ${AXIS_LABEL[round.axis]} 비교`}
        desc={hasData
          ? "성과가 쌓이고 있어요. 하단 발표자 빨리감기 +7일로 충분한 데이터가 모이면 자동 결산해요."
          : "방금 게재했어요. 하단 발표자 빨리감기 +7일을 눌러 성과를 쌓아보세요."}
      />
      <VerdictStrip live />
      <div className="grid grid-cols-2 gap-4">
        <AdMetricCard label="A" tag="챔피언" variant={round.champion} ad={report.ads[0]} spec={spec} hasData={hasData} accent={false} axis={round.axis} delta={primaryDelta(spec, pa, pb)} />
        <AdMetricCard label="B" tag="챌린저" variant={round.challenger} ad={report.ads[1]} spec={spec} hasData={hasData} accent axis={round.axis} delta={primaryDelta(spec, pb, pa)} />
      </div>
    </div>
  );
}

function MetricCat({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl bg-[var(--w-bg-alternative)] p-3">
      <div className="grid grid-cols-2 gap-y-2 gap-x-4">{children}</div>
    </div>
  );
}

function AdMetricCard({ label, tag, variant, ad, spec, hasData, accent, mark, axis, prohibited, real, delta }: {
  label: string; tag: string; variant: TourVariant; ad: AdReport; spec: TourMetricSpec;
  hasData: boolean; accent: boolean; mark?: string; axis: TourAxis; prohibited?: string[]; real?: boolean; delta?: number;
}) {
  const v = (s: string) => (hasData ? s : "—");
  const lead = hasData && delta != null && delta > spec.leadEpsilon;
  const leadStr = spec.kind === "cpm" ? krw(Math.round(delta ?? 0)) : (delta ?? 0).toFixed(2);
  return (
    <Card className="p-4" style={accent ? { borderColor: "var(--w-primary-normal)" } : undefined}>
      <div className="flex items-center gap-1.5 mb-3">
        <span style={{ width: 22, height: 22, borderRadius: "50%", background: accent ? "var(--w-primary-soft)" : "var(--w-bg-alternative)", border: `1.5px solid ${accent ? "var(--w-primary-normal)" : "var(--w-line-normal)"}`, color: accent ? "var(--w-primary-press)" : "var(--w-fg-neutral)", display: "grid", placeItems: "center" }} className="font-bold text-[11px]">{label}</span>
        <span className="font-semibold text-[13px]" style={{ color: accent ? "var(--w-primary-press)" : "var(--w-fg-neutral)" }}>{tag}</span>
        {mark && <Chip variant={mark === "승격" ? "live" : "neutral"}>{mark}</Chip>}
      </div>
      <div className="flex items-baseline gap-2 mb-3">
        <span className="font-semibold text-[10px] uppercase tracking-[0.05em] text-[var(--w-fg-alternative)]">{spec.rateLabel}</span>
        <span className="font-bold text-[26px] leading-none tabular-nums" style={{ color: accent ? "var(--w-primary-press)" : "var(--w-fg-strong)" }}>{hasData ? formatPrimary(spec, primaryMetricValue(spec, ad)) : "—"}</span>
        {lead && <span className="font-bold text-[13px] text-[var(--w-status-positive)]">▲ {leadStr}</span>}
      </div>
      <VariantBody variant={variant} only={axis} prohibited={prohibited} />
      {/* 실 유저 — Meta 실측 4지표 + 실측 파생 단가(CPM·CPC)만. reach·빈도·링크클릭은 시드 추정이라 숨김(ADR-038 fake-performance). */}
      {real ? (
        <div className="mt-3 pt-3 border-t border-[var(--w-line-normal)] flex flex-col gap-3">
          <MetricCat>
            <Metric label="노출" value={v(ad.impressions.toLocaleString("ko-KR"))} />
            <Metric label="클릭" value={v(ad.clicks.toLocaleString("ko-KR"))} />
          </MetricCat>
          <MetricCat>
            <Metric label="지출" value={v(krw(ad.spend))} />
            <Metric label="CPM" value={v(krw(ad.cpm))} />
            <Metric label="CPC" value={v(krw(ad.cpc))} />
          </MetricCat>
        </div>
      ) : (
        <div className="mt-3 pt-3 border-t border-[var(--w-line-normal)] flex flex-col gap-3">
          <MetricCat>
            <Metric label="노출" value={v(ad.impressions.toLocaleString("ko-KR"))} />
            <Metric label="도달" value={v(ad.reach.toLocaleString("ko-KR"))} />
            <Metric label="빈도" value={v(ad.frequency.toFixed(2))} />
            <Metric label="CPM" value={v(krw(ad.cpm))} />
          </MetricCat>
          <MetricCat>
            <Metric label="클릭" value={v(ad.clicks.toLocaleString("ko-KR"))} />
            <Metric label="링크 클릭" value={v(ad.linkClicks.toLocaleString("ko-KR"))} />
            <Metric label="CPC" value={v(krw(ad.cpc))} />
          </MetricCat>
          <MetricCat>
            <Metric label="지출" value={v(krw(ad.spend))} />
            <Metric label="남은 예산" value={v(krw(ad.budgetRemaining))} />
          </MetricCat>
        </div>
      )}
    </Card>
  );
}

// Meta A/B 최종 판정 박스 — winner/confidence_level/status. 결산 후에만 확정, 라이브는 측정 중.
function VerdictStrip({ report, winnerIsB, live }: { report?: RoundReport; winnerIsB?: boolean; live?: boolean }) {
  if (live || !report) {
    return (
      <div className="flex items-center gap-2 py-2.5 px-4 rounded-xl bg-[var(--w-bg-elevated)] border border-[var(--w-line-normal)]">
        <Icon name="spinner" size={13} spin />
        <span className="font-semibold text-[12px] text-[var(--w-fg-neutral)]">측정 중 — 결산하면 승자·신뢰도가 확정돼요</span>
      </div>
    );
  }
  const completed = report.status === "COMPLETED";
  const pct = Math.round(report.confidenceLevel * 100);
  return (
    <div className="flex flex-col gap-2 py-3 px-4 rounded-xl" style={{ background: "var(--w-primary-soft)", border: "1px solid var(--w-primary-weak)" }}>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[15px] leading-none">🏆</span>
        <span className="font-bold text-[13px] text-[var(--w-primary-press)]">최종 판정</span>
        <span className="font-semibold text-[13px] text-[var(--w-fg-strong)]">승자 {winnerIsB ? "B안 (챌린저)" : "A안 (챔피언)"}</span>
        <span className="font-medium text-[12px] text-[var(--w-fg-neutral)]">· 신뢰도 {pct}%</span>
        <Chip variant={completed ? "live" : "neutral"} className="ml-auto">{report.status}</Chip>
      </div>
      <div className="h-1.5 rounded-full bg-[var(--w-line-normal)] overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: completed ? "var(--w-primary-normal)" : "var(--w-fg-alternative)" }} />
      </div>
    </div>
  );
}

function SettledResult({ round, dailyBudget, spec, prohibited, isReal }: { round: TourRound; dailyBudget: number; spec: TourMetricSpec; prohibited?: string[]; isReal?: boolean }) {
  const winnerIsB = round.rawWinner === "B";
  const kpis = round.adKpis ?? [
    { ctr: round.verdict?.ctrA ?? 0, impressions: 0, clicks: 0, spend: 0 },
    { ctr: round.verdict?.ctrB ?? 0, impressions: 0, clicks: 0, spend: 0 },
  ];
  // 실 라운드는 fastForwardDays 가 없으므로 게재 기간(MIN_ROUND_DAYS)으로 예산 파생(표시 단가용).
  const reportDays = isReal ? MIN_ROUND_DAYS : round.fastForwardDays;
  const report = buildRoundReport(kpis, { seed: round.campaignId, dailyBudget, days: reportDays, objective: spec.id });
  const completed = report.status === "COMPLETED";
  const pct = Math.round(report.confidenceLevel * 100);
  const sig = completed ? `통계적으로 유의 (신뢰도 ${pct}%)` : `통계적으론 불충분 (신뢰도 ${pct}%)`;
  const promo = winnerIsB
    ? completed
      ? "챌린저가 새 챔피언으로 승격됐어요."
      : `그래도 ${spec.rateLabel} 우위라 챌린저를 잠정 승격 — 다음 라운드에서 재검증해요.`
    : "챔피언이 자리를 지켰어요.";
  const pa = primaryMetricValue(spec, report.ads[0]);
  const pb = primaryMetricValue(spec, report.ads[1]);
  return (
    <div className="flex flex-col gap-3">
      {round.hypothesis && <HypothesisBanner h={round.hypothesis} />}
      <DecisionResultBand round={round} />
      <div className="font-medium text-[12px] text-[var(--w-fg-neutral)]">
        {round.hypothesis ? leverLabel(round.hypothesis.lever) : AXIS_LABEL[round.axis]} 비교 · {sig} · {promo}
      </div>
      <div className="grid grid-cols-2 gap-4">
        <AdMetricCard label="A" tag="챔피언" variant={round.champion} ad={report.ads[0]} spec={spec} hasData accent={!winnerIsB} mark={winnerIsB ? undefined : "방어"} axis={round.axis} real={isReal} delta={primaryDelta(spec, pa, pb)} />
        <AdMetricCard label="B" tag="챌린저" variant={round.challenger} ad={report.ads[1]} spec={spec} hasData accent={winnerIsB} mark={winnerIsB ? "승격" : undefined} axis={round.axis} prohibited={prohibited} real={isReal} delta={primaryDelta(spec, pb, pa)} />
      </div>
    </div>
  );
}

/* ─── auto-running (무인 라운드 전환) 🤖 ─────────────────── */

// 판정 전 진행 상태 (기능명세 3-1). 노출이 모자란 동안은 남은 노출 수를 먼저 보여 준다.
function waitingText(remainDays: number, shortfall?: number): string {
  if (shortfall && shortfall > 0) return `데이터 모으는 중 · 판정까지 노출 ${shortfall.toLocaleString()}회 남았어요`;
  if (remainDays > 0) return `데이터 모으는 중 · 판정까지 약 ${remainDays}일 남았어요`;
  return "Meta 결과를 기다리는 중 · 곧 판정해요";
}

function AutoBetweenPanel({ t, lastSettled, dailyBudget, spec, isReal, busy, canApprove, onRequest, onApprove, onReject, onExtend, onRaise }: {
  t: Tournament;
  lastSettled: TourRound | null;
  dailyBudget: number;
  spec: TourMetricSpec;
  isReal: boolean;
  busy: boolean;
  canApprove: boolean;
  onRequest: (aiConfirmed: boolean) => void;
  onApprove: () => void;
  onReject: (reason: string) => void;
  onExtend: () => void;
  onRaise: () => void;
}) {
  const last = t.rounds.at(-1);
  if (isReal && last?.status === "unjudgeable") {
    return (
      <UnjudgeableBand t={t} round={last} busy={busy} canDecide={canApprove} onExtend={onExtend} onRaise={onRaise} />
    );
  }
  if (isReal) {
    return (
      <div className="flex flex-col gap-4">
        {lastSettled && <SettledResult round={lastSettled} dailyBudget={dailyBudget} spec={spec} isReal={isReal} />}
        {t.pendingChallenger ? (
          <LaunchRequestPanel
            t={t}
            busy={busy}
            canApprove={canApprove}
            onRequest={onRequest}
            onApprove={onApprove}
            onReject={onReject}
          />
        ) : t.experimentState === "creative_prep" || t.experimentState === "in_review" ? (
          <div className="flex flex-col gap-3">
            <DecisionBanner title="도전 소재를 만들어 주세요" desc="기준 소재와 나란히 보면서 바꾸는 요소만 고쳐요. 만든 뒤 검수를 거치면 게재를 요청할 수 있어요." />
            <div className="flex justify-end"><CreativeLink id={t.id} label="소재 만들기" primary /></div>
          </div>
        ) : (
          <AutoBanner title="다음 실험 초안을 만들고 있어요" desc="판정 결과를 바탕으로 다음 도전 소재를 준비해요. 준비되면 여기서 확인하고 게재할 수 있어요." />
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {lastSettled && <SettledResult round={lastSettled} dailyBudget={dailyBudget} spec={spec} isReal={isReal} />}
      <AutoBanner
        title="자동 진행 중 — 다음 챌린저를 준비하고 있어요"
        desc={isReal
          ? "AI 가 우세 안을 챔피언으로 올리고 다음 챌린저를 자동으로 붙여요. 서버가 다음 라운드를 게재하면 여기서 이어볼 수 있어요."
          : "AI 가 우세 안을 챔피언으로 올리고 다음 챌린저를 자동으로 붙여요. 하단 발표자 빨리감기 +7일로 다음 라운드를 굴려보세요."}
      />
    </div>
  );
}

function CreativeLink({ id, label, primary }: { id: string; label: string; primary?: boolean }) {
  return (
    <Link
      href={`/ab-tests/${id}/creative`}
      className={
        primary
          ? "inline-flex items-center h-10 px-4 rounded-lg text-[14px] font-semibold bg-[var(--w-primary-normal)] text-white no-underline"
          : "inline-flex items-center h-10 px-4 rounded-lg text-[14px] font-semibold border border-[var(--w-line-normal)] text-[var(--w-fg-strong)] no-underline"
      }
    >
      {label}
    </Link>
  );
}

// 다음 실험 게재 요청과 승인 (기능 7). 요청과 승인은 따로 누르는 두 단계다 (정책서 11.2).
// 승인 상세는 승인 화면(/approvals)과 같은 부품이다. 버튼은 화면 힌트일 뿐이고 역할·담당 검사는 서버가 다시 한다.
function LaunchRequestPanel({ t, busy, canApprove, onRequest, onApprove, onReject }: {
  t: Tournament;
  busy: boolean;
  canApprove: boolean;
  onRequest: (aiConfirmed: boolean) => void;
  onApprove: () => void;
  onReject: (reason: string) => void;
}) {
  const r = t.launchRequest;
  const pending = r?.status === "pending";
  const approvals = useQuery({
    queryKey: creativeKeys.approvals("all"),
    queryFn: () => fetchApprovals("all"),
    enabled: pending && canApprove,
  });
  const entry = approvals.data?.toApprove.find((e) => e.tournament.id === t.id);

  if (r?.status === "launching" || r?.status === "failed") {
    // failed 는 위쪽 오류 안내의 "다시 시도"가 맡는다.
    return r.status === "launching" ? <AutoBanner title="Meta에 올리는 중이에요" desc="광고를 꺼진 상태로 만든 뒤, 모두 만들어지면 켜요." /> : null;
  }

  if (!pending) return <RequestBar t={t} busy={busy} onRequest={onRequest} />;

  return (
    <div className="flex flex-col gap-3">
      <DecisionBanner
        title="승인 대기"
        desc={`${r?.requestedBy ?? "팀원"}님이 게재를 요청했어요. 두 소재와 예상 비용을 확인하고 승인해 주세요.`}
      />
      {entry ? (
        <ApprovalDetail entry={entry} busy={busy} onApprove={onApprove} onReject={onReject} />
      ) : (
        <span className="self-end font-medium text-[13px] text-[var(--w-fg-neutral)]">
          {canApprove ? "승인 내용을 불러오는 중이에요." : "이 브랜드의 담당 직원과 팀장이 승인해요."}
        </span>
      )}
      <div className="flex justify-end"><CreativeLink id={t.id} label="소재 보기" /></div>
    </div>
  );
}

// 게재 요청 전 검사 12가지 중 처음 걸린 하나를 안내와 바로가기로 보여 준다 (정책서 11.1).
function RequestBar({ t, busy, onRequest }: { t: Tournament; busy: boolean; onRequest: (aiConfirmed: boolean) => void }) {
  const r = t.launchRequest;
  const [aiConfirmed, setAiConfirmed] = useState(false);
  const check = useQuery({
    queryKey: creativeKeys.launchCheck(t.id, aiConfirmed),
    queryFn: () => fetchLaunchCheck(t.id, aiConfirmed),
  });
  const failure = check.data?.failure ?? null;
  return (
    <div className="flex flex-col gap-3">
      {r?.status === "rejected" ? (
        <DecisionBanner title="반려됐어요" desc={`${r.rejectReason ?? ""} — 도전 소재를 고친 뒤 다시 요청해 주세요.`} />
      ) : (
        <DecisionBanner title="다음 실험 준비됐어요" desc="기준 소재와 도전 소재를 확인하고 게재를 요청해 주세요. 승인하면 Meta 에 광고가 올라가요." />
      )}
      {failure && <FailureNotice failure={failure} />}
      {t.creativeAi && (
        <label className="inline-flex items-center gap-2 font-medium text-[13px] text-[var(--w-fg-strong)] cursor-pointer">
          <input type="checkbox" checked={aiConfirmed} onChange={(e) => setAiConfirmed(e.target.checked)} />
          AI로 만든 소재예요. 표시 여부를 확인했어요.
        </label>
      )}
      <div className="flex justify-end gap-2">
        <CreativeLink id={t.id} label="소재 보기" />
        <Button variant="primary" type="button" disabled={busy || !!failure || check.isLoading} onClick={() => onRequest(aiConfirmed)}>
          {r?.status === "rejected" ? "다시 요청하기" : "게재 요청하기"}
        </Button>
      </div>
    </div>
  );
}

/* ─── winner-handling (봉투 소진) 🧑 — ADR-035 ⓐ ────────── */

function WinnerHandlingPanel({ t, onPromote, onRefill, onArchive }: {
  t: Tournament; onPromote: () => void; onRefill: () => void; onArchive: () => void;
}) {
  const spec = tourMetricSpec(t.objective);
  const startCtr = t.rounds[0]?.verdict?.ctrA ?? t.championCtr;
  const lift = startCtr > 0 ? (primaryDelta(spec, t.championCtr, startCtr) / startCtr) * 100 : 0;
  const settled = t.rounds.filter((r) => r.status === "settled").length;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3 py-4 px-5 rounded-xl bg-[var(--w-primary-soft)] border border-[var(--w-primary-weak)]">
        <span className="text-[22px] leading-none">🏆</span>
        <div>
          <div className="font-bold text-[15px] leading-[1.3] text-[var(--w-primary-press)]">예산을 다 썼어요 — 위너 처리를 결정해주세요</div>
          <div className="font-medium text-[13px] leading-[1.5] text-[var(--w-fg-neutral)] mt-1">
            {settled}개 라운드 무인 진행 · 최종 {spec.rateLabel} {formatPrimary(spec, t.championCtr)}
            {lift > 0.5 && <span className="text-[var(--w-status-positive)] font-semibold"> · 출발 대비 +{lift.toFixed(0)}%</span>}
            . 돈이 드는 결정이라 자동으로 넘기지 않아요.
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2.5">
        <Button variant="primary" type="button" onClick={onPromote}>
          <Icon name="sparkles" size={14} /> 실제 캠페인으로 승격
        </Button>
        <Button variant="secondary" type="button" onClick={onRefill}>예산 리필해서 계속</Button>
        <Button variant="secondary" type="button" className="ml-auto" onClick={onArchive}>종료하고 보관</Button>
      </div>
    </div>
  );
}

/* ─── done ──────────────────────────────────────────────── */

// ADR-061 — 종결 사유별 done 카드 sub-state. 색만이 아니라 아이콘+헤드라인 병행(a11y, ADR-049).
const DONE_REASON: Record<NonNullable<Tournament["completionReason"]>, { icon: string; title: string }> = {
  converged: { icon: "🎯", title: "이기는 광고를 찾았어요 — 토너먼트를 멈췄어요" },
  "budget-exhausted": { icon: "💰", title: "예산을 다 써서 토너먼트가 끝났어요" },
  "cap-reached": { icon: "⛔", title: "누적 상한까지 써서 토너먼트가 끝났어요" },
};

function DonePanel({ t, onCreate }: { t: Tournament; onCreate: () => void }) {
  const spec = tourMetricSpec(t.objective);
  const startCtr = t.rounds[0]?.verdict?.ctrA ?? t.championCtr;
  const lift = startCtr > 0 ? (primaryDelta(spec, t.championCtr, startCtr) / startCtr) * 100 : 0;
  const meta = DONE_REASON[t.completionReason ?? "budget-exhausted"];
  const env = t.envelope ?? {};
  const ceiling = env.autoRefill?.hardCap ?? env.totalBudget ?? 0;
  const remaining = Math.max(0, ceiling - t.spentBudget);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3 py-4 px-5 rounded-xl" style={{ background: "var(--w-primary-soft)", border: "1px solid var(--w-primary-weak)" }}>
        <span className="text-[22px] leading-none" aria-hidden>{meta.icon}</span>
        <div>
          <div className="font-bold text-[15px] leading-[1.3] text-[var(--w-primary-press)]">{meta.title}</div>
          <div className="font-medium text-[13px] leading-[1.5] text-[var(--w-fg-neutral)] mt-1">
            {t.rounds.filter((r) => r.status === "settled").length}개 라운드 진행 · 최종 {spec.rateLabel} {formatPrimary(spec, t.championCtr)}
            {lift > 0.5 && <span className="text-[var(--w-status-positive)] font-semibold"> · 출발 대비 +{lift.toFixed(0)}%</span>}
          </div>
          {/* ADR-061 — ②수렴 멈춤은 절대 평가("충분히 좋아요") 금지. 사실(남은 예산·시작 대비 변화량)만 표기. */}
          {t.completionReason === "converged" && (
            <div className="font-medium text-[13px] leading-[1.5] text-[var(--w-fg-neutral)] mt-1.5">
              남은 예산 {krw(remaining)} · 시작 대비 {spec.rateLabel} {formatPrimary(spec, startCtr)} → {formatPrimary(spec, t.championCtr)}
            </div>
          )}
        </div>
      </div>
      <Button variant="primary" type="button" onClick={onCreate} className="w-fit">
        <Icon name="sparkles" size={14} /> 이 챔피언으로 광고 만들기
      </Button>
    </div>
  );
}

/* ─── 라운드 기록 ───────────────────────────────────────── */

function RoundHistory({ rounds, summary, dailyBudget, spec, isReal }: { rounds: TourRound[]; summary: string; dailyBudget: number; spec: TourMetricSpec; isReal: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <div className="font-bold text-[14px] text-[var(--w-fg-strong)]">라운드 기록</div>
        <div className="font-medium text-[12px] text-[var(--w-fg-neutral)]">{summary}</div>
      </div>
      <div className="flex flex-col gap-2">
        {rounds.map((r) => {
          const winnerIsB = r.rawWinner === "B";
          const imp = (r.adKpis?.[0].impressions ?? 0) + (r.adKpis?.[1].impressions ?? 0);
          const spend = (r.adKpis?.[0].spend ?? 0) + (r.adKpis?.[1].spend ?? 0);
          const expanded = open === r.index;
          return (
            <div key={r.index} className="flex flex-col">
              <button
                type="button"
                onClick={() => setOpen(expanded ? null : r.index)}
                aria-expanded={expanded}
                className="flex items-center gap-3 py-3 px-4 rounded-xl bg-[var(--w-bg-elevated)] border border-[var(--w-line-normal)] text-left cursor-pointer hover:border-[var(--w-line-strong)] transition-colors"
              >
                <span className="font-bold text-[12px] text-[var(--w-fg-alternative)] w-12">R{r.index}</span>
                <Chip variant="neutral">{r.hypothesis ? leverLabel(r.hypothesis.lever) : AXIS_LABEL[r.axis]}</Chip>
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="font-medium text-[13px] text-[var(--w-fg-neutral)] truncate">
                    {r.hypothesis ? r.hypothesis.statement : `A ${formatPrimary(spec, r.verdict?.ctrA ?? 0)} → B ${formatPrimary(spec, r.verdict?.ctrB ?? 0)}`}
                    {winnerIsB && <span className="text-[var(--w-status-positive)] font-semibold"> ▲</span>}
                  </span>
                  <span className="font-medium text-[11px] text-[var(--w-fg-alternative)]">
                    노출 {imp.toLocaleString("ko-KR")} · 지출 {krw(spend)}
                  </span>
                </div>
                {r.hypothesis?.verdict ? (
                  <Chip variant={VERDICT_META[r.hypothesis.verdict].chip} className="ml-auto">
                    {VERDICT_META[r.hypothesis.verdict].mark} {VERDICT_META[r.hypothesis.verdict].label}
                  </Chip>
                ) : (
                  <Chip variant={winnerIsB ? "live" : "neutral"} className="ml-auto">
                    {winnerIsB ? "챌린저 승격" : "챔피언 방어"}
                  </Chip>
                )}
                <Icon name="chev-down" size={16} className={`text-[var(--w-fg-alternative)] transition-transform ${expanded ? "rotate-180" : ""}`} />
              </button>
              {expanded && (
                <div className="mt-2">
                  <SettledResult round={r} dailyBudget={dailyBudget} spec={spec} isReal={isReal} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ─── 변형 편집기 ───────────────────────────────────────── */

function VariantEditor({ value, onChange, onCancel, onSave, saveLabel }: {
  value: TourVariant; onChange: (v: TourVariant) => void; onCancel: () => void; onSave: () => void; saveLabel: string;
}) {
  const canSave = value.headline.trim() && value.primaryText.trim();
  return (
    <Card className="p-4 flex flex-col gap-3">
      <div>
        <div className="font-medium text-[11px] text-[var(--w-fg-alternative)] mb-1">헤드라인</div>
        <input
          type="text"
          value={value.headline}
          onChange={(e) => onChange({ ...value, headline: e.target.value })}
          className="w-full bg-[var(--w-bg-normal)] border border-[var(--w-line-normal)] rounded-lg px-3 py-2.5 font-semibold text-[14px] text-[var(--w-fg-strong)] outline-none focus:border-[var(--w-primary-normal)]"
        />
      </div>
      <div>
        <div className="font-medium text-[11px] text-[var(--w-fg-alternative)] mb-1">광고 카피</div>
        <textarea
          value={value.primaryText}
          onChange={(e) => onChange({ ...value, primaryText: e.target.value })}
          rows={3}
          className="w-full bg-[var(--w-bg-normal)] border border-[var(--w-line-normal)] rounded-lg px-3 py-2.5 font-medium text-[13px] leading-[1.55] text-[var(--w-fg-strong)] outline-none focus:border-[var(--w-primary-normal)] resize-none"
        />
      </div>
      <div className="flex gap-2.5">
        <Button variant="secondary" type="button" onClick={onCancel}>취소</Button>
        <Button variant="primary" type="button" disabled={!canSave} className="ml-auto" onClick={onSave}>{saveLabel}</Button>
      </div>
    </Card>
  );
}
