"use client";

// 소재 화면(기능 2)과 승인 화면(기능 7)이 부르는 서버 조회·동작. 실 유저 전용 — 둘러보기에는 이 화면이 없다.

import type { Tournament } from "./engine";

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string })?.error || "요청에 실패했어요. 잠시 뒤 다시 해 주세요.");
  return data as T;
}

const post = <T>(url: string, body?: object) =>
  json<T>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });

export type RuleViolation = {
  rule: string;
  severity: "block" | "warn";
  field: "headline" | "primary_text" | "cta" | null;
  start: number | null;
  end: number | null;
  message: string;
};

export type RuleCheck = { blocks: number; warns: number; violations: RuleViolation[] };

export type CreativeView = {
  tournament: Tournament;
  check: RuleCheck;
  selfReviewAllowed: boolean;
  canReview: boolean;
  canEdit: boolean;
  editBlocked: string | null;
};

export type SaveCreative = { headline?: string; primaryText?: string; imageUrl?: string; origin: "ai" | "human" };
export type Candidates = { headlines: string[]; primaryTexts: string[]; ai: string };

export const creativeKeys = {
  one: (id: string) => ["experiment", "creative", id] as const,
  settings: ["experiment", "review-settings"] as const,
  approvals: (scope: string) => ["experiment", "approvals", scope] as const,
  launchCheck: (id: string, ai: boolean) => ["experiment", "launch-check", id, ai] as const,
};

const base = (id: string) => `/api/experiments/${encodeURIComponent(id)}/creative`;

export const fetchCreative = (id: string) => json<CreativeView>(base(id));
export const saveCreative = (id: string, body: SaveCreative) => post<CreativeView>(base(id), body);
export const fetchCandidates = (id: string, body: { field: "headline" | "primary_text"; instruction?: string; current?: string }) =>
  post<Candidates>(`${base(id)}/candidates`, body);
export const requestReview = (id: string) => post<CreativeView>(`${base(id)}/request-review`);
export const completeReview = (id: string) => post<CreativeView>(`${base(id)}/complete-review`);
export const withdrawReview = (id: string) => post<CreativeView>(`${base(id)}/withdraw-review`);

export const fetchReviewSettings = () => json<{ selfReviewAllowed: boolean }>("/api/experiments/review-settings");
export const saveReviewSettings = (selfReviewAllowed: boolean) =>
  json<{ selfReviewAllowed: boolean }>("/api/experiments/review-settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ selfReviewAllowed }),
  });

export type LaunchFailure = { code: string; message: string; fixPath: string | null };
export const fetchLaunchCheck = (id: string, aiLabelConfirmed: boolean) =>
  json<{ failure: LaunchFailure | null }>(`/api/tournaments/${encodeURIComponent(id)}/launch-check?aiLabelConfirmed=${aiLabelConfirmed}`);

export type Budget = { hasPlan: boolean; enforced: boolean; cap: number; used: number; cost: number; remaining: number };
export type ApprovalEntry = {
  tournament: Tournament;
  brandName: string;
  canApprove: boolean;
  canReview: boolean;
  budget: Budget;
  check: RuleCheck;
  failure: LaunchFailure | null;
  estimatedTotal: number;
};
export type ApprovalLists = { toApprove: ApprovalEntry[]; toReview: ApprovalEntry[]; mine: ApprovalEntry[] };
export const fetchApprovals = (scope: "mine" | "all") =>
  json<ApprovalLists>(`/api/experiments/approvals${scope === "mine" ? "?scope=mine" : ""}`);

// 규칙 어긴 곳 밑줄용 — 글자 위치 구간으로 본문을 쪼갠다.
export function underlineSegments(text: string, violations: RuleViolation[], field: RuleViolation["field"]): { text: string; bad: boolean }[] {
  const spans = violations
    .filter((v) => v.field === field && v.start !== null && v.end !== null)
    .map((v) => [v.start as number, v.end as number] as const)
    .sort((a, b) => a[0] - b[0]);
  const out: { text: string; bad: boolean }[] = [];
  let at = 0;
  for (const [s, e] of spans) {
    if (s < at) continue;
    if (s > at) out.push({ text: text.slice(at, s), bad: false });
    out.push({ text: text.slice(s, e), bad: true });
    at = e;
  }
  if (at < text.length) out.push({ text: text.slice(at), bad: false });
  return out.length ? out : [{ text, bad: false }];
}
