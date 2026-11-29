"use client";

// 실험 만들기·판정 불가 띠가 부르는 서버 조회 (기능 1·3). 실 유저 전용 — 둘러보기는 위젯이 따로 채운다.

import type { BundlesView, HypothesisDraft } from "./experiment";
import type { ChangeElement } from "./engine";

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string })?.error || "요청에 실패했어요. 잠시 뒤 다시 해 주세요.");
  return data as T;
}

export const experimentKeys = {
  bundles: (brandId: string) => ["experiment", "bundles", brandId] as const,
  tried: (brandId: string, objective: string, product: string) => ["experiment", "tried", brandId, objective, product] as const,
  suggestions: (id: string) => ["experiment", "suggestions", id] as const,
};

export const fetchBundles = (brandId: string) =>
  json<BundlesView>(`/api/experiments/bundles?brandProfileId=${encodeURIComponent(brandId)}`);

// 요소 → "효과 없음"으로 끝난 횟수 (정책서 9.2)
export const fetchTriedElements = (brandId: string, objective: string, product: string) =>
  json<Record<string, number>>(
    `/api/experiments/tried-elements?brandProfileId=${encodeURIComponent(brandId)}&objective=${encodeURIComponent(objective)}&productName=${encodeURIComponent(product)}`,
  );

export const fetchHypothesisDrafts = (body: {
  brandProfileId: string;
  productName: string;
  objective: string;
  element?: ChangeElement | null; // 없으면 AI 가 초안마다 요소를 골라 준다
  brandDescription?: string;
  productDescription?: string;
}) =>
  json<{ drafts: HypothesisDraft[] }>("/api/experiments/hypothesis-drafts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then((d) => d.drafts);

export type Suggestions = { available: boolean; extendDays: number; suggestedDailyBudget: number; shortfall: number };
export const fetchSuggestions = (id: string) => json<Suggestions>(`/api/tournaments/${encodeURIComponent(id)}/suggestions`);
