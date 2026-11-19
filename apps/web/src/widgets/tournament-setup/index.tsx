"use client";

// 실험 만들기 (기능 1, 명세 화면 1-1). 한 화면에서 위에서 아래로 채우고, 오른쪽 "이 실험" 요약이 같이 바뀐다. 스텝퍼 없음.
// 실 유저는 이번 달 승인된 월간 계획의 묶음에서 고르고, 저장하면 "소재 준비 중"이 된다(소재 만들기는 기능 2).
// 둘러보기(데모)는 계획·AI 초안 서버가 없어 같은 화면에서 계획 없는 브랜드처럼 동작한다.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import Icon from "@shared/ui/Icon";
import { Button } from "@shared/ui/Button";
import { Select } from "@shared/ui/Select";
import { Callout } from "@shared/ui/Callout";
import { startTournament } from "@entities/ab-test/tournament/runner";
import { getTournament, upsertTournament } from "@entities/ab-test/tournament/tournament";
import type { ChangeElement, TourVariant } from "@entities/ab-test/tournament/engine";
import { TOUR_OBJECTIVE_OPTIONS, tourMetricSpec } from "@entities/ab-test/tournament/objective-metric";
import {
  BUDGET_PRESETS,
  DEFAULT_DAILY_BUDGET,
  DEFAULT_DAYS,
  ELEMENT_OPTIONS,
  EMPTY_HYPOTHESIS_HINT,
  MAX_HYPOTHESIS,
  canSave,
  expectedCost,
  hypothesisError,
  inferObjective,
  overRemaining,
  type HypothesisDraft,
} from "@entities/ab-test/tournament/experiment";
import {
  experimentKeys,
  fetchBundles,
  fetchHypothesisDrafts,
  fetchTriedElements,
} from "@entities/ab-test/tournament/experiment-api";
import { campaignKeys, fetchCampaigns } from "@entities/campaign/api";
import { listBrowse } from "@entities/campaign/browse/store";
import { browseCampaignToSummary } from "@entities/campaign/browse/summary";
import { MOCK_CAMPAIGN_SUMMARIES } from "@/lib/mock-campaigns";
import { DEMO_AD_IMAGES } from "@/lib/demo/mock-images";
import { useBrandProfileStorage } from "@features/brand-profile/model/useBrandProfileStorage";
import type { SopSection } from "@features/brand-profile/model/policy";
import { useProducts } from "@shared/lib/products";
import { Summary } from "./Summary";

const OBJECTIVE_FROM_META: Record<string, string> = {
  OUTCOME_TRAFFIC: "traffic",
  OUTCOME_AWARENESS: "awareness",
  OUTCOME_ENGAGEMENT: "engagement",
  OUTCOME_LEADS: "leads_call",
};

const krw = (n: number) => `${Math.round(n).toLocaleString()}원`;
const INPUT =
  "w-full bg-[var(--w-bg-elevated)] border border-[var(--w-line-normal)] rounded-lg px-3.5 py-2.5 font-medium text-[14px] leading-[1.5] text-[var(--w-fg-strong)] outline-none focus:border-[var(--w-primary-normal)] focus:shadow-[var(--w-focus-ring)] placeholder:text-[var(--w-fg-alternative)]";

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 p-5 rounded-xl bg-[var(--w-bg-elevated)] border border-[var(--w-line-normal)]">
      <div>
        <h2 className="m-0 w-h4 text-[var(--w-fg-strong)]">{title}</h2>
        {hint && <p className="m-0 mt-1 w-caption text-[var(--w-fg-neutral)]">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export default function ExperimentSetup({ real = false }: { real?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const fromCampaignId = params.get("from");
  const { profile, profiles, activeId } = useBrandProfileStorage();
  const brandId = activeId ?? "";
  const { products } = useProducts(brandId);
  const activeEntry = profiles.find((p) => p.id === brandId);

  // 오늘의 결정에서 들어오면 가설과 바꾸는 요소가 채워진 채로 열린다 (정책서 15절).
  const [hypothesis, setHypothesis] = useState(params.get("hypothesis")?.slice(0, MAX_HYPOTHESIS) ?? "");
  const elementParam = params.get("element");
  const [element, setElement] = useState<ChangeElement | null>(
    ELEMENT_OPTIONS.some((o) => o.value === elementParam) ? (elementParam as ChangeElement) : null,
  );

  const [newBundle, setNewBundle] = useState(!!fromCampaignId);
  const [bundleIndex, setBundleIndex] = useState<number | null>(null);
  const [objective, setObjective] = useState("traffic");
  const [productName, setProductName] = useState("");
  const [productId, setProductId] = useState("");
  const [useExisting, setUseExisting] = useState(!!fromCampaignId);
  const [campaignId, setCampaignId] = useState(fromCampaignId ?? "");
  const [dailyBudget, setDailyBudget] = useState(DEFAULT_DAILY_BUDGET);
  const [customBudget, setCustomBudget] = useState(false);
  const [days, setDays] = useState(DEFAULT_DAYS);
  const [landingUrl, setLandingUrl] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  /* ── 월간 계획 ── */
  const bundlesQ = useQuery({
    queryKey: experimentKeys.bundles(brandId),
    queryFn: () => fetchBundles(brandId),
    enabled: real && !!brandId,
    retry: false,
  });
  const plan = bundlesQ.data;
  const planRequired = real && !!plan?.planRequired;
  const approved = !!plan?.approved;
  const bundles = plan?.bundles ?? [];
  const planBlocked = planRequired && !approved;
  const showCards = real && approved && bundles.length > 0;
  const planHref = `/plans/${encodeURIComponent(brandId)}/${plan?.month ?? ""}`;

  function pickBundle(i: number) {
    const b = bundles[i];
    setNewBundle(false);
    setBundleIndex(i);
    setObjective(inferObjective(b.goal));
    setProductName(b.product);
    setProductId(products.find((p) => p.name.trim() === b.product.trim())?.id ?? "");
    setUseExisting(false);
  }

  function startNewBundle() {
    setNewBundle(true);
    setBundleIndex(null);
  }

  // 계획이 없는 브랜드나 둘러보기는 처음부터 새 묶음 칸을 연다. 계획의 묶음이 하나도 없어도 같다.
  const formOpen = newBundle || !showCards;

  // 제품을 목록에서 고르는 경우 첫 제품을 미리 골라 둔다.
  useEffect(() => {
    if (formOpen && bundleIndex === null && products.length && !productName) {
      setProductId(products[0].id);
      setProductName(products[0].name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, formOpen]);

  useEffect(() => {
    if (products.length && !landingUrl) {
      const u = products.find((p) => p.id === productId)?.targetUrl;
      if (u) setLandingUrl(u);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  const planMatch =
    bundles.find((b) => inferObjective(b.goal) === objective && b.product.trim().toLowerCase() === productName.trim().toLowerCase()) ?? null;
  const notInPlan = planRequired && approved && formOpen && !!productName.trim() && !planMatch;
  const chosenBundle = bundleIndex !== null ? bundles[bundleIndex] : planMatch;

  /* ── 기존 광고로 시작 — 새 묶음 안에서만 ── */
  const campaignsQ = useQuery({
    queryKey: campaignKeys.list("all"),
    queryFn: () => fetchCampaigns("all"),
    enabled: real && formOpen && useExisting,
    retry: false,
  });
  const campaigns = useMemo(
    () => (real ? (campaignsQ.data ?? []) : [...listBrowse().map(browseCampaignToSummary), ...MOCK_CAMPAIGN_SUMMARIES]),
    [real, campaignsQ.data],
  );
  const selectedAd = useExisting && formOpen ? (campaigns.find((c) => c.id === campaignId) ?? null) : null;
  useEffect(() => {
    if (fromCampaignId && selectedAd) setObjective(OBJECTIVE_FROM_META[selectedAd.objective] ?? "traffic");
  }, [fromCampaignId, selectedAd]);

  /* ── 효과 없음으로 끝난 요소 (정책서 9.2) ── */
  const triedQ = useQuery({
    queryKey: experimentKeys.tried(brandId, objective, productName),
    queryFn: () => fetchTriedElements(brandId, objective, productName),
    enabled: real && !!brandId && !!productName.trim(),
    retry: false,
  });
  const tried = triedQ.data ?? {};

  /* ── 가설 AI 초안 ── */
  const draftsM = useMutation({
    mutationFn: async (): Promise<HypothesisDraft[]> => {
      if (real) {
        return fetchHypothesisDrafts({
          brandProfileId: brandId,
          productName,
          objective,
          element,
          brandDescription: profile.brandDescription,
          productDescription: products.find((p) => p.id === productId)?.description,
        });
      }
      return [
        { statement: `${productName || "이 상품"}의 가격이나 혜택을 맨 앞에 쓰면 클릭이 늘 것이다`, basis: "근거 없음, 새로 시도", element: "headline" },
        { statement: "첫 문장을 질문으로 시작하면 더 오래 읽을 것이다", basis: "근거 없음, 새로 시도", element: "primary_text" },
        { statement: "사용 장면이 보이는 이미지가 제품 사진보다 클릭을 더 받을 것이다", basis: "근거 없음, 새로 시도", element: "image" },
      ];
    },
  });

  const cost = expectedCost(dailyBudget, days);
  const remaining = real && plan?.approved ? plan.monthRemaining : null;
  const over = overRemaining(cost, remaining);
  const draft = { product: productName, hypothesis, element, dailyBudget, days };
  const ready = canSave(draft) && !planBlocked && !notInPlan && (!formOpen || !useExisting || !!selectedAd);

  const prohibitedWords = useMemo(
    () =>
      activeEntry?.policy?.find((s): s is Extract<SopSection, { type: "prohibited_words" }> => s.type === "prohibited_words")?.data.words ?? [],
    [activeEntry],
  );

  async function save() {
    if (!ready || saving) return;
    setSaving(true);
    setError("");
    try {
      const startingChampion: TourVariant | undefined = selectedAd
        ? { headline: selectedAd.headline, primaryText: selectedAd.primaryText ?? "", imageUrl: selectedAd.imageUrl || (real ? "" : DEMO_AD_IMAGES[0]) }
        : undefined;
      const spec = tourMetricSpec(objective);
      const startingCtr = selectedAd ? (spec.kind === "cpm" ? spec.seedDefault : selectedAd.ctr) : spec.seedDefault;
      const description = products.find((p) => p.id === productId)?.description ?? profile.brandDescription ?? "";
      const base = {
        productId: productId || "manual",
        productName: productName.trim(),
        brandDescription: profile.brandDescription ?? description,
        productDescription: description,
        tone: profile.tone || "warm",
        objective,
        dailyBudget,
        envelope: { totalBudget: cost },
        startingCtr,
        championSource: startingChampion ? ("existing" as const) : ("ai" as const),
        startingChampion,
        championSourceName: selectedAd?.name,
        prohibitedWords,
      };

      if (real) {
        const res = await fetch("/api/tournaments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...base,
            brandProfileId: brandId,
            goalId: objective,
            linkUrl: landingUrl.trim(),
            ctaType: "LEARN_MORE",
            countries: ["KR"],
            ageMin: 18,
            ageMax: 65,
            experiment: { hypothesis: hypothesis.trim(), element, days, bundleIndex: bundleIndex ?? chosenBundle?.index },
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || "실험을 저장하지 못했어요. 잠시 뒤 다시 해 주세요.");
        router.push(`/ab-tests/${data.id as string}`);
        return;
      }

      const id = await startTournament({ ...base, brandProfileId: brandId || "browse" });
      const t = getTournament(id);
      if (t) {
        upsertTournament({ ...t, hypothesisText: hypothesis.trim(), changeElement: element ?? undefined, experimentDays: days, experimentState: "creative_prep" });
      }
      router.push(`/ab-tests/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "실험을 저장하지 못했어요. 잠시 뒤 다시 해 주세요.");
      setSaving(false);
    }
  }

  const hypoErr = hypothesis ? hypothesisError(hypothesis) : null;

  return (
    <div className="px-5 lg:px-12 py-9 pb-32 lg:pb-16 max-w-[1140px] w-full mx-auto flex flex-col gap-6" data-screen-label="실험 만들기">
      <button
        type="button"
        onClick={() => router.push("/ab-tests")}
        className="bg-transparent border-none p-0 cursor-pointer inline-flex items-center gap-1.5 font-semibold text-[13px] leading-none text-[var(--w-fg-neutral)] hover:underline self-start"
      >
        <Icon name="arrow-left" size={13} /> 광고 실험
      </button>
      <div>
        <h1 className="m-0 w-h1 text-[var(--w-fg-strong)]">실험 만들기</h1>
        <p className="m-0 mt-1.5 w-body text-[var(--w-fg-neutral)]">가설 하나와 바꾸는 요소 하나를 정해요. 이긴 이유를 알 수 있어요.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_minmax(320px,360px)] gap-7 items-start">
        <div className="flex flex-col gap-5 min-w-0">
          {/* 실험 묶음 */}
          <Section title="실험 묶음" hint="이번 달 승인된 월간 계획 안에서 골라요.">
            {planBlocked && (
              <Callout tone="cautionary" icon="warn" title="이번 달 승인된 광고 계획이 없어요">
                <span className="font-medium text-[13px] leading-[1.5] text-[var(--w-fg-strong)]">
                  계획이 승인되기 전에는 새 실험을 올릴 수 없어요. <Link href={planHref} className="underline">월간 계획 열기</Link>
                </span>
              </Callout>
            )}
            {showCards && (
              <div className="flex flex-col gap-2">
                {bundles.map((b) => (
                  <button
                    key={b.index}
                    type="button"
                    onClick={() => pickBundle(b.index)}
                    aria-pressed={bundleIndex === b.index}
                    className={`text-left p-3.5 rounded-lg border cursor-pointer bg-[var(--w-bg-elevated)] ${bundleIndex === b.index ? "border-[var(--w-primary-normal)] bg-[var(--w-primary-soft)]" : "border-[var(--w-line-normal)]"}`}
                  >
                    <div className="font-bold text-[14px] text-[var(--w-fg-strong)]">{b.product || "상품 이름 없음"}</div>
                    <div className="font-medium text-[13px] text-[var(--w-fg-neutral)]">
                      목표 {b.goal || "—"} · 남은 예산 {krw(b.remaining)}
                    </div>
                  </button>
                ))}
                <Button variant={newBundle ? "primary" : "secondary"} size="sm" type="button" onClick={startNewBundle} className="self-start">
                  새 묶음
                </Button>
              </div>
            )}

            {formOpen && !planBlocked && (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5 w-label text-[var(--w-fg-strong)]">
                    목표
                    <Select value={objective} onChange={setObjective} options={TOUR_OBJECTIVE_OPTIONS} />
                  </label>
                  <label className="flex flex-col gap-1.5 w-label text-[var(--w-fg-strong)]">
                    상품
                    {products.length > 0 ? (
                      <Select
                        value={productId}
                        onChange={(id) => {
                          setProductId(id);
                          setProductName(products.find((p) => p.id === id)?.name ?? "");
                        }}
                        options={products.map((p) => ({ value: p.id, label: p.name }))}
                      />
                    ) : (
                      <input className={INPUT} value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="예) 수분 가득 비건 크림" />
                    )}
                  </label>
                </div>
                {notInPlan && (
                  <Callout tone="cautionary" icon="warn">
                    <span className="font-medium text-[13px] leading-[1.5] text-[var(--w-fg-strong)]">
                      이 상품이나 목표는 이번 달 계획에 없어요. 월간 계획을 고쳐 고객에게 다시 승인받아 주세요.{" "}
                      <Link href={planHref} className="underline">월간 계획 열기</Link>
                    </span>
                  </Callout>
                )}
                {/* 기존 광고로 시작 — 새 묶음 안에서만 보인다 */}
                <label className="inline-flex items-center gap-2 font-semibold text-[13px] text-[var(--w-fg-strong)] cursor-pointer">
                  <input type="checkbox" checked={useExisting} onChange={(e) => setUseExisting(e.target.checked)} />
                  기존 광고로 시작
                </label>
                {useExisting && (
                  <Select
                    value={campaignId}
                    onChange={setCampaignId}
                    options={[{ value: "", label: "기존 광고를 골라 주세요" }, ...campaigns.map((c) => ({ value: c.id, label: c.headline || c.name }))]}
                  />
                )}
              </div>
            )}
          </Section>

          {/* 가설 */}
          <Section title="가설" hint="무엇을 바꾸면 무엇이 달라질지 한 줄로 적어요.">
            <div>
              <Button variant="secondary" size="sm" type="button" disabled={!productName.trim() || draftsM.isPending} onClick={() => draftsM.mutate()}>
                <Icon name="sparkles" size={14} /> {draftsM.isPending ? "만드는 중…" : "AI 초안 받기"}
              </Button>
            </div>
            {draftsM.isError && (
              <p className="m-0 font-medium text-[13px] text-[var(--w-status-negative)]">
                {draftsM.error instanceof Error ? draftsM.error.message : "초안을 만들지 못했어요. 직접 적어 주세요."}
              </p>
            )}
            {draftsM.data && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {draftsM.data.map((d, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setHypothesis(d.statement);
                      if (d.element) setElement(d.element);
                    }}
                    className={`text-left p-3 rounded-lg border cursor-pointer bg-[var(--w-bg-elevated)] flex flex-col gap-1.5 ${hypothesis === d.statement ? "border-[var(--w-primary-normal)] bg-[var(--w-primary-soft)]" : "border-[var(--w-line-normal)]"}`}
                  >
                    <span className="font-semibold text-[13px] leading-[1.5] text-[var(--w-fg-strong)]">{d.statement}</span>
                    <span className="w-caption text-[var(--w-fg-alternative)]">{d.basis}</span>
                  </button>
                ))}
              </div>
            )}
            <textarea
              className={`${INPUT} resize-none`}
              rows={2}
              maxLength={MAX_HYPOTHESIS}
              value={hypothesis}
              onChange={(e) => setHypothesis(e.target.value)}
              placeholder="직접 쓰기 — 예) 헤드라인에 가격을 넣으면 클릭이 늘 것이다"
            />
            <div className="flex justify-between w-caption">
              <span className={hypoErr || !hypothesis ? "text-[var(--w-status-negative)]" : "text-[var(--w-fg-alternative)]"}>
                {!hypothesis ? EMPTY_HYPOTHESIS_HINT : (hypoErr ?? "")}
              </span>
              <span className="text-[var(--w-fg-alternative)]">{hypothesis.length}/{MAX_HYPOTHESIS}</span>
            </div>
          </Section>

          {/* 바꾸는 요소 */}
          <Section title="바꾸는 요소" hint="한 번에 하나만 바꿔야 이긴 이유를 알 수 있어요.">
            <div className="grid grid-cols-2 gap-2.5">
              {ELEMENT_OPTIONS.map((o) => {
                const done = tried[o.value] ?? 0;
                return (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => setElement(o.value)}
                    aria-pressed={element === o.value}
                    className={`text-left p-3.5 rounded-lg border cursor-pointer bg-[var(--w-bg-elevated)] ${element === o.value ? "border-[var(--w-primary-normal)] bg-[var(--w-primary-soft)]" : "border-[var(--w-line-normal)]"} ${done > 0 && element !== o.value ? "opacity-50" : ""}`}
                  >
                    <div className="font-bold text-[14px] text-[var(--w-fg-strong)]">{o.label}</div>
                    <div className="w-caption text-[var(--w-fg-neutral)]">{o.hint}</div>
                    {done > 0 && <div className="mt-1 font-semibold text-[12px] text-[var(--w-status-cautionary)]">이미 시험했어요 · 효과 없음</div>}
                  </button>
                );
              })}
            </div>
          </Section>

          {/* 예산과 기간 */}
          <Section title="예산과 기간" hint="하루 예산은 두 소재에 반씩 나눠요.">
            <div className="flex flex-wrap gap-2">
              {BUDGET_PRESETS.map((v) => (
                <Button key={v} type="button" size="sm" variant={!customBudget && dailyBudget === v ? "primary" : "secondary"} onClick={() => { setCustomBudget(false); setDailyBudget(v); }}>
                  {v / 10000}만
                </Button>
              ))}
              <Button type="button" size="sm" variant={customBudget ? "primary" : "secondary"} onClick={() => setCustomBudget(true)}>
                직접 입력
              </Button>
            </div>
            {customBudget && (
              <input className={INPUT} type="number" min={10000} step={1000} value={dailyBudget || ""} onChange={(e) => setDailyBudget(Number(e.target.value))} placeholder="하루 예산(원), 1만 원 이상" />
            )}
            <label className="flex items-center gap-2 w-label text-[var(--w-fg-strong)]">
              기간
              <input className={`${INPUT} !w-24`} type="number" min={4} max={30} value={days || ""} onChange={(e) => setDays(Number(e.target.value))} />일
            </label>
            <label className="flex flex-col gap-1.5 w-label text-[var(--w-fg-strong)]">
              도착 주소 (나중에 정해도 돼요)
              <input className={INPUT} value={landingUrl} onChange={(e) => setLandingUrl(e.target.value)} placeholder="https://" />
            </label>
          </Section>

          {error && (
            <Callout tone="negative" icon="warn">
              <span className="font-medium text-[13px] leading-[1.5] text-[var(--w-status-negative)]">{error}</span>
            </Callout>
          )}
        </div>

        <Summary draft={draft} cost={cost} remaining={remaining} over={over} ready={ready} saving={saving} onSave={save} />
      </div>
    </div>
  );
}
