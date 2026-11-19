// 브랜드 목록·브랜드 고르기가 쓰는 요약과 순수 규칙 (기능 10-1, 기능명세 1.2).

import type { ClientStage } from "@entities/client/model";

export interface BrandOverview {
  id: string;
  name: string;
  managerEmail: string | null;
  /** 내가 담당하는 브랜드인가. */
  mine: boolean;
  adAccountReady: boolean;
  profileReady: boolean;
  rulesReady: boolean;
  planReady: boolean;
  activeExperiments: number;
  pendingApprovals: number;
}

export const brandOverviewKey = ["brand-overview"] as const;

export async function fetchBrandOverview(): Promise<BrandOverview[]> {
  const res = await fetch("/api/brands/overview");
  if (!res.ok || res.redirected) throw new Error("브랜드 목록을 불러오지 못했어요.");
  const data = (await res.json()) as { items?: BrandOverview[] };
  return data.items ?? [];
}

/** 이메일 앞부분을 이름처럼 쓴다. 구성원에게는 이름이 따로 없다. shortcut: 이름 입력 칸이 생기면 그 값을 쓴다. */
export function personName(email: string | null | undefined): string {
  if (!email) return "담당 직원 없음";
  return email.split("@")[0];
}

export const READINESS_LABELS = [
  { key: "adAccountReady", label: "광고 계정" },
  { key: "profileReady", label: "프로필" },
  { key: "rulesReady", label: "규칙" },
  { key: "planReady", label: "첫 계획" },
] as const;

export function readinessDone(b: BrandOverview): number {
  return READINESS_LABELS.filter((r) => b[r.key]).length;
}

/** 고르기 목록 순서: 내 담당 브랜드가 먼저, 그 뒤에 다른 브랜드. */
export function splitForPicker(items: BrandOverview[]): { mine: BrandOverview[]; others: BrandOverview[] } {
  return { mine: items.filter((b) => b.mine), others: items.filter((b) => !b.mine) };
}

export type BrandFilter = "mine" | "all" | "ended";

/** 종료됨은 고객사가 "종료" 단계인 브랜드다. 종료된 브랜드는 내 담당·전체에서 뺀다. */
export function filterBrands(
  items: BrandOverview[],
  filter: BrandFilter,
  stageOf: (brandId: string) => ClientStage | undefined,
): BrandOverview[] {
  const ended = (b: BrandOverview) => stageOf(b.id) === "ended";
  if (filter === "ended") return items.filter(ended);
  return items.filter((b) => !ended(b) && (filter === "all" || b.mine));
}

export const CONTRACT_LABEL: Record<ClientStage, string> = {
  inquiry: "문의 중",
  consult: "상담 중",
  proposal: "제안 중",
  contract: "계약 중",
  renewal: "재계약 대기",
  ended: "종료",
};
