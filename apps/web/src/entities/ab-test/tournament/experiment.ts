// 실험 (기능 1·3) — 새 실험 만들기 화면과 실험 상세 띠가 함께 쓰는 순수 값과 규칙.
// server-safe: "use client" 없음.

import type { ChangeElement, ExperimentState } from "./engine";
import { TOUR_OBJECTIVE_OPTIONS } from "./objective-metric";

export const EXPERIMENT_STATE_LABEL: Record<ExperimentState, string> = {
  drafting: "작성 중",
  creative_prep: "소재 준비 중",
  in_review: "검수 중",
  awaiting_approval: "승인 대기",
  rejected: "반려됨",
  meta_review: "Meta 검토 중",
  meta_rejected: "Meta 거절",
  running: "데이터 모으는 중",
  paused: "멈춤",
  decided: "결과 나옴",
  undecidable: "판정 불가",
  cancelled: "취소됨",
};

export const ELEMENT_OPTIONS: { value: ChangeElement; label: string; hint: string }[] = [
  { value: "headline", label: "헤드라인", hint: "광고 제목" },
  { value: "primary_text", label: "첫 문장", hint: "본문의 첫 줄" },
  { value: "image", label: "이미지", hint: "글자는 그대로, 이미지만" },
  { value: "cta", label: "행동 유도 버튼", hint: "“더 알아보기” 같은 버튼" },
];

export function elementLabel(e: ChangeElement | undefined): string {
  return ELEMENT_OPTIONS.find((o) => o.value === e)?.label ?? "";
}

export const BUDGET_PRESETS = [30000, 50000, 100000, 200000] as const;
export const DEFAULT_DAILY_BUDGET = 30000;
export const DEFAULT_DAYS = 7;
export const MIN_DAILY_BUDGET = 10000; // 정책서 9.4
export const MAX_DAILY_BUDGET = 1000000;
export const MIN_HYPOTHESIS = 10; // 정책서 9.3
export const MAX_HYPOTHESIS = 120;
export const EMPTY_HYPOTHESIS_HINT = "무엇을 확인하려는지 한 줄만 적어 주세요.";

export function expectedCost(dailyBudget: number, days: number): number {
  return Math.max(0, dailyBudget) * Math.max(0, days);
}

export function hypothesisError(text: string): string | null {
  const t = text.trim();
  if (!t) return EMPTY_HYPOTHESIS_HINT;
  if (t.length < MIN_HYPOTHESIS || t.length > MAX_HYPOTHESIS) return `가설은 ${MIN_HYPOTHESIS}자 이상 ${MAX_HYPOTHESIS}자 이하로 적어 주세요.`;
  return null;
}

export type ExperimentDraft = {
  product: string; // 상품 이름
  hypothesis: string;
  element: ChangeElement | null;
  dailyBudget: number;
  days: number;
};

// 오른쪽 "이 실험" 요약의 네 줄 — 상품 · 가설 · 바꾸는 것 · 예산과 기간. 다 차야 저장할 수 있다.
export type SummaryLine = { key: "product" | "hypothesis" | "element" | "budget"; filled: boolean; hint: string };

export function summaryLines(d: ExperimentDraft): SummaryLine[] {
  return [
    { key: "product", filled: !!d.product.trim(), hint: "상품을 골라 주세요." },
    { key: "hypothesis", filled: hypothesisError(d.hypothesis) === null, hint: hypothesisError(d.hypothesis) ?? "" },
    { key: "element", filled: d.element !== null, hint: "바꾸는 요소를 하나 골라 주세요." },
    {
      key: "budget",
      filled: d.dailyBudget >= MIN_DAILY_BUDGET && d.dailyBudget <= MAX_DAILY_BUDGET && d.days >= 4,
      hint: `하루 예산은 ${MIN_DAILY_BUDGET.toLocaleString()}원 이상, 기간은 4일 이상으로 정해 주세요.`,
    },
  ];
}

export function canSave(d: ExperimentDraft): boolean {
  return summaryLines(d).every((l) => l.filled);
}

// 예상 총비용이 남은 금액을 넘으면 저장은 되지만 게재 요청 때 막힌다 (명세 화면 1-1).
export function overRemaining(cost: number, remaining: number | null): boolean {
  return remaining !== null && cost > remaining;
}

// 월간 계획의 목표는 글이라 광고 목표 코드와 이름으로 맞춘다. 못 맞추면 사이트 방문 유도.
export function inferObjective(goalText: string): string {
  const g = goalText.trim().toLowerCase();
  const hit = TOUR_OBJECTIVE_OPTIONS.find((o) => o.value === g || o.label === goalText.trim());
  if (hit) return hit.value;
  if (/인지|알리/.test(g)) return "awareness";
  if (/참여/.test(g)) return "engagement";
  if (/문의|통화|전화|행동/.test(g)) return "leads_call";
  return "traffic";
}

// 서버 값 그대로 — GET /experiments/bundles
export type PlanBundle = { index: number; goal: string; product: string; axes: string; budget: number; used: number; remaining: number };
export type BundlesView = {
  month: string;
  planRequired: boolean;
  approved: boolean;
  budgetCap?: number;
  monthRemaining: number;
  bundles: PlanBundle[];
};
export type HypothesisDraft = { statement: string; basis: string; learningId?: string | null; element?: ChangeElement | null };
