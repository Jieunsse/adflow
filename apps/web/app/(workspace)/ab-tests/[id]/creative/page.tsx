"use client";

// 소재 나란히 보기 (기능 2-1·2-2). 기준 소재와 도전 소재를 나란히 두고 바꾸는 요소만 고친다.
// 같은 화면이 검수 모드도 겸한다 — 검수 요청과 검수 완료는 아래 줄에서 한다.

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Icon from "@shared/ui/Icon";
import { Button } from "@shared/ui/Button";
import { Card } from "@shared/ui/Card";
import { Chip } from "@shared/ui/Chip";
import { Callout } from "@shared/ui/Callout";
import { Skeleton } from "@shared/ui/Skeleton";
import { ErrorState } from "@shared/ui/ErrorState";
import { useToast } from "@shared/ui/Toast";
import { cn } from "@shared/lib/cn";
import ChallengerImageGen from "@widgets/tournament-setup/ChallengerImageGen";
import { CreativePreview, type PreviewRatio } from "@widgets/creative-review/CreativePreview";
import { RuleResult } from "@widgets/creative-review/RuleResult";
import { elementLabel, EXPERIMENT_STATE_LABEL } from "@entities/ab-test/tournament/experiment";
import {
  completeReview,
  creativeKeys,
  fetchCandidates,
  fetchCreative,
  requestReview,
  saveCreative,
  withdrawReview,
  type Candidates,
  type CreativeView,
} from "@entities/ab-test/tournament/creative-api";
import { REFINE_PRESETS } from "@entities/creative/refine-presets";

const HEADLINE_MAX = 25; // 정책서 10.2
const PRIMARY_MAX = 200;

type Draft = { headline: string; primaryText: string; imageUrl: string };

export default function CreativePage() {
  const { id } = useParams<{ id: string }>();
  const { data: session } = useSession();
  const browseMode = !!session?.browseMode;
  const q = useQuery({
    queryKey: creativeKeys.one(id),
    queryFn: () => fetchCreative(id),
    enabled: !!session && !browseMode,
  });

  if (browseMode) {
    return (
      <div className="px-12 py-9 max-w-[760px] mx-auto">
        <ErrorState title="둘러보기에서는 소재 화면을 쓸 수 없어요" reason="광고 계정을 연결하고 실험을 만들면 여기서 소재를 만들 수 있어요." />
      </div>
    );
  }
  if (q.isError) {
    return (
      <div className="px-12 py-9 max-w-[760px] mx-auto">
        <ErrorState title="소재를 불러오지 못했어요" reason={q.error instanceof Error ? q.error.message : "잠시 뒤 다시 해 주세요."} onAction={() => q.refetch()} />
      </div>
    );
  }
  if (!q.data) {
    return (
      <div className="px-12 py-9 max-w-[1100px] mx-auto flex flex-col gap-4">
        <Skeleton className="h-8 w-60" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  return <Editor id={id} view={q.data} />;
}

function Editor({ id, view }: { id: string; view: CreativeView }) {
  const router = useRouter();
  const showToast = useToast();
  const qc = useQueryClient();
  const t = view.tournament;
  const saved = t.pendingChallenger;
  const el = t.changeElement;
  const editsHeadline = !el || el === "headline";
  const editsText = !el || el === "primary_text";
  const editsImage = el === "image";

  const [draft, setDraft] = useState<Draft>({
    headline: saved?.headline ?? t.champion.headline,
    primaryText: saved?.primaryText ?? t.champion.primaryText,
    imageUrl: saved?.imageUrl ?? t.champion.imageUrl ?? "",
  });
  const [origin, setOrigin] = useState<"ai" | "human">("human");
  const [ratio, setRatio] = useState<PreviewRatio>("1:1");
  const [cands, setCands] = useState<Candidates | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const state = t.experimentState;
  const dirty =
    !saved ||
    saved.headline !== draft.headline ||
    saved.primaryText !== draft.primaryText ||
    (saved.imageUrl ?? "") !== draft.imageUrl;
  const headlineLen = [...draft.headline].length;
  const textLen = [...draft.primaryText].length;
  const tooLong = (editsHeadline && headlineLen > HEADLINE_MAX) || (editsText && textLen > PRIMARY_MAX);
  const empty = (editsHeadline && headlineLen < 1) || (editsText && textLen < 1) || (editsImage && !draft.imageUrl);

  const run = async (key: string, fn: () => Promise<CreativeView | void>, ok?: string) => {
    setBusy(key);
    try {
      const next = await fn();
      if (next) qc.setQueryData(creativeKeys.one(id), next);
      if (ok) showToast(ok);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "처리하지 못했어요. 잠시 뒤 다시 해 주세요.");
    } finally {
      setBusy(null);
    }
  };

  const pick = (field: "headline" | "primary_text", value: string) => {
    setDraft((d) => (field === "headline" ? { ...d, headline: value } : { ...d, primaryText: value }));
    setOrigin("ai");
  };

  const suggest = (field: "headline" | "primary_text", instruction?: string) =>
    run(`gen-${field}`, async () => {
      const current = field === "headline" ? draft.headline : draft.primaryText;
      const res = await fetchCandidates(id, { field, instruction, current });
      const list = field === "headline" ? res.headlines : res.primaryTexts;
      if (list.length === 0) throw new Error("규칙에 맞는 후보를 만들지 못했어요. 다시 만들어 주세요.");
      if (instruction) pick(field, list[0]); // 다듬기는 첫 결과를 바로 채운다
      else setCands(res);
    });

  const draftViolations = saved && !dirty ? view.check.violations : [];
  const preview = { headline: draft.headline, primaryText: draft.primaryText, imageUrl: draft.imageUrl || undefined };

  return (
    <div className="px-12 py-9 pb-28 max-w-[1180px] w-full mx-auto flex flex-col gap-6" data-screen-label="소재 나란히 보기">
      <button
        type="button"
        onClick={() => router.push(`/ab-tests/${id}`)}
        className="bg-transparent border-none p-0 cursor-pointer inline-flex items-center gap-1.5 font-semibold text-[13px] leading-none text-[var(--w-fg-neutral)] hover:underline self-start"
      >
        <Icon name="arrow-left" size={13} /> 실험으로 돌아가기
      </button>

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          {state && <Chip variant={state === "in_review" ? "review" : "neutral"} dot>{EXPERIMENT_STATE_LABEL[state]}</Chip>}
          {t.creativeReviewedBy && <Chip variant="live" dot>검수 완료</Chip>}
        </div>
        <h1 className="m-0 font-bold text-[26px] leading-[1.25] tracking-[-0.024em] text-[var(--w-fg-strong)]">소재 만들기 · {t.productName}</h1>
        <p className="m-0 font-medium text-[14px] leading-[1.5] text-[var(--w-fg-neutral)]">
          {t.hypothesisText ? `가설: ${t.hypothesisText}` : "기준 소재와 도전 소재를 나란히 보고 고쳐요."}
          {el ? ` · 바꾸는 요소: ${elementLabel(el)}` : ""}
        </p>
      </div>

      {!view.canEdit && view.editBlocked && (
        <Callout tone="cautionary" icon="warn" size="sm">{view.editBlocked}</Callout>
      )}
      {el === "cta" && (
        <Callout tone="cautionary" icon="warn" size="sm">
          행동 유도 버튼을 바꾸는 실험은 아직 이 화면에서 만들 수 없어요. 다른 요소로 새 실험을 만들어 주세요.
        </Callout>
      )}

      <div className="flex items-center gap-2">
        <span className="font-semibold text-[13px] text-[var(--w-fg-neutral)]">피드 비율</span>
        {(["1:1", "4:5"] as PreviewRatio[]).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRatio(r)}
            aria-pressed={ratio === r}
            className={cn(
              "h-8 px-3 rounded-lg border text-[13px] font-semibold cursor-pointer",
              ratio === r
                ? "bg-[var(--w-fg-strong)] text-[var(--w-bg-elevated)] border-[var(--w-fg-strong)]"
                : "bg-[var(--w-bg-elevated)] text-[var(--w-fg-strong)] border-[var(--w-line-normal)]",
            )}
          >
            {r}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr_360px] gap-5 items-start">
        <CreativePreview title="기준 소재" tag="지금 쓰는 소재" variant={t.champion} ratio={ratio} />
        <CreativePreview title="도전 소재" tag={dirty ? "저장 전" : "저장됨"} variant={preview} ratio={ratio} changed={el} violations={draftViolations} />

        <Card className="flex flex-col gap-4 p-4">
          <h2 className="m-0 font-bold text-[15px] text-[var(--w-fg-strong)]">{el ? `${elementLabel(el)} 고치기` : "도전 소재 고치기"}</h2>
          <p className="m-0 w-caption text-[var(--w-fg-neutral)]">바꾸는 요소만 고칠 수 있어요. 나머지는 기준 소재와 같게 잠겨요.</p>

          {editsHeadline && (
            <Field
              label="헤드라인"
              count={headlineLen}
              max={HEADLINE_MAX}
              input={
                <input
                  value={draft.headline}
                  disabled={!view.canEdit}
                  onChange={(e) => { setDraft({ ...draft, headline: e.target.value }); setOrigin("human"); }}
                  className="w-full h-10 rounded-lg border border-[var(--w-line-normal)] px-3 text-[13px] bg-[var(--w-bg-elevated)] text-[var(--w-fg-strong)]"
                />
              }
              onGenerate={() => suggest("headline")}
              onRefine={(ins) => suggest("headline", ins)}
              busy={busy}
              field="headline"
              disabled={!view.canEdit}
              candidates={cands?.headlines}
              onPick={(v) => pick("headline", v)}
            />
          )}
          {editsText && (
            <Field
              label={el === "primary_text" ? "본문 (첫 문장을 바꿔요)" : "본문"}
              count={textLen}
              max={PRIMARY_MAX}
              input={
                <textarea
                  value={draft.primaryText}
                  disabled={!view.canEdit}
                  rows={6}
                  onChange={(e) => { setDraft({ ...draft, primaryText: e.target.value }); setOrigin("human"); }}
                  className="w-full rounded-lg border border-[var(--w-line-normal)] p-3 text-[13px] bg-[var(--w-bg-elevated)] text-[var(--w-fg-strong)]"
                />
              }
              onGenerate={() => suggest("primary_text")}
              onRefine={(ins) => suggest("primary_text", ins)}
              busy={busy}
              field="primary_text"
              disabled={!view.canEdit}
              candidates={cands?.primaryTexts}
              onPick={(v) => pick("primary_text", v)}
            />
          )}
          {editsImage && (
            <ChallengerImageGen
              headline={t.champion.headline}
              primaryText={t.champion.primaryText}
              tone={t.tone}
              outcome={t.objective}
              productName={t.productName}
              productDescription={t.productDescription}
              referenceUrl={t.champion.imageUrl}
              value={draft.imageUrl}
              onChange={(url) => { setDraft({ ...draft, imageUrl: url }); setOrigin("ai"); }}
            />
          )}

          <div className="flex flex-col gap-1.5">
            <Button
              variant="primary"
              type="button"
              disabled={!view.canEdit || !dirty || tooLong || empty || el === "cta" || busy !== null}
              onClick={() =>
                run("save", () =>
                  saveCreative(id, {
                    headline: draft.headline,
                    primaryText: draft.primaryText,
                    imageUrl: draft.imageUrl || undefined,
                    origin,
                  }),
                  "저장했어요",
                )
              }
            >
              저장하기
            </Button>
            {tooLong && <span className="w-caption text-[var(--w-status-negative)]">글자 수를 넘으면 저장할 수 없어요. 줄여 주세요.</span>}
            <p className="m-0 w-caption text-[var(--w-fg-alternative)]">
              {t.creativeAi ? `${t.creativeAi}로 생성` : "사람이 만듦"}
              {t.creativeHumanEdited ? " · 사람이 고침" : ""}
            </p>
          </div>
        </Card>
      </div>

      <RuleResult check={view.check} stale={dirty} />

      <ReviewBar id={id} view={view} dirty={dirty} busy={busy} run={run} />
    </div>
  );
}

function Field({ label, count, max, input, onGenerate, onRefine, busy, field, disabled, candidates, onPick }: {
  label: string;
  count: number;
  max: number;
  input: React.ReactNode;
  onGenerate: () => void;
  onRefine: (instruction: string) => void;
  busy: string | null;
  field: "headline" | "primary_text";
  disabled: boolean;
  candidates?: string[];
  onPick: (v: string) => void;
}) {
  const left = max - count;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-[13px] text-[var(--w-fg-strong)]">{label}</span>
        <span className={cn("w-caption", left < 0 ? "text-[var(--w-status-negative)]" : "text-[var(--w-fg-neutral)]")}>
          {left >= 0 ? `${left}자 남았어요` : `${-left}자 넘었어요`}
        </span>
      </div>
      {input}
      <div className="flex flex-wrap gap-1.5">
        <Button variant="secondary" size="sm" type="button" disabled={disabled || busy !== null} onClick={onGenerate}>
          {busy === `gen-${field}` ? "만드는 중…" : "AI 후보 만들기"}
        </Button>
        {REFINE_PRESETS.map((p) => (
          <Button key={p.id} variant="ghost" size="sm" type="button" disabled={disabled || busy !== null} onClick={() => onRefine(p.instruction)}>
            {p.label}
          </Button>
        ))}
      </div>
      {candidates && candidates.length > 0 && (
        <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
          {candidates.map((c) => (
            <li key={c}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onPick(c)}
                className="w-full text-left rounded-lg border border-[var(--w-line-normal)] p-2.5 text-[13px] leading-[1.5] text-[var(--w-fg-strong)] bg-[var(--w-bg-elevated)] cursor-pointer hover:bg-[var(--w-bg-neutral)]"
              >
                {c}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ReviewBar({ id, view, dirty, busy, run }: {
  id: string;
  view: CreativeView;
  dirty: boolean;
  busy: string | null;
  run: (key: string, fn: () => Promise<CreativeView | void>, ok?: string) => Promise<void>;
}) {
  const t = view.tournament;
  const state = t.experimentState;
  if (!state) return null; // 예전 실험은 검수 단계가 없다
  const blocked = view.check.blocks > 0;
  const why = dirty ? "먼저 저장해 주세요." : blocked ? "막기 규칙을 어긴 곳을 고친 뒤에 요청할 수 있어요." : null;

  return (
    <Card className="flex flex-col gap-3 p-4">
      <h2 className="m-0 font-bold text-[15px] text-[var(--w-fg-strong)]">검수</h2>
      {state === "creative_prep" && !t.creativeReviewedBy && (
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className="font-medium text-[13px] text-[var(--w-fg-neutral)]">{why ?? "소재가 완성됐으면 검수를 요청해 주세요. 콘텐츠 마케터가 확인해요."}</span>
          <Button variant="primary" type="button" disabled={!!why || !t.pendingChallenger || busy !== null} onClick={() => run("review", () => requestReview(id), "검수를 요청했어요")}>
            검수 요청
          </Button>
        </div>
      )}
      {state === "in_review" && (
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className="font-medium text-[13px] text-[var(--w-fg-neutral)]">
            {view.canReview
              ? why ?? "고칠 곳을 고친 뒤 검수 완료를 눌러 주세요. 고친 부분은 사람이 고침으로 남아요."
              : view.selfReviewAllowed
                ? "검수를 기다리고 있어요. 콘텐츠 마케터나 팀장이 확인해요."
                : "검수를 기다리고 있어요. 본인이 만든 소재는 본인이 검수할 수 없어요."}
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" type="button" disabled={busy !== null} onClick={() => run("withdraw", () => withdrawReview(id), "검수 요청을 거뒀어요")}>
              요청 거두기
            </Button>
            {view.canReview && (
              <Button variant="primary" type="button" disabled={!!why || busy !== null} onClick={() => run("done", () => completeReview(id), "검수를 마쳤어요")}>
                검수 완료
              </Button>
            )}
          </div>
        </div>
      )}
      {state === "creative_prep" && t.creativeReviewedBy && (
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className="font-medium text-[13px] text-[var(--w-fg-neutral)]">
            {t.creativeReviewedBy}님이 검수했어요{t.creativeReviewedBy === t.creativeRequestedBy ? " (본인 검수)" : ""}. 이제 게재를 요청할 수 있어요.
          </span>
          <Link href={`/ab-tests/${id}`} className="inline-flex items-center h-10 px-4 rounded-lg text-[14px] font-semibold bg-[var(--w-primary-normal)] text-white no-underline">
            게재 요청하러 가기
          </Link>
        </div>
      )}
      {(state === "awaiting_approval" || state === "rejected") && (
        <span className="font-medium text-[13px] text-[var(--w-fg-neutral)]">
          {state === "awaiting_approval" ? "게재 승인을 기다리고 있어요. 소재를 고치면 요청이 취소되고 검수를 다시 받아요." : "반려됐어요. 소재를 고치면 검수를 다시 받아야 해요."}
        </span>
      )}
    </Card>
  );
}
