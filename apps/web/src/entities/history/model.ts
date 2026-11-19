// Meta 지난 광고 가져오기 (기능 9). 서버 HistoryView·HistoryImport·PastAd 와 같은 모양이다.

export interface PastAd {
  id: string;
  adId: string;
  name?: string;
  headline?: string;
  primaryText?: string;
  imageUrl?: string;
  startedAt?: string;
  endedAt?: string;
  spend?: number;
  ctr?: number;
  impressions?: number;
  clicks?: number;
}

export interface HistoryImport {
  id: string;
  adAccountId: string;
  status: "running" | "done" | "failed";
  progress?: number;
  adCount?: number;
  error?: string;
  startedAt: string;
  finishedAt?: string;
}

export interface HypothesisCandidate {
  element: "headline" | "primary_text";
  hypothesis: string;
}

export interface HistoryView {
  lastImport: HistoryImport | null;
  ads: PastAd[];
  candidates: HypothesisCandidate[];
}

/** 가져오는 중이면 2초마다 다시 읽는다. 끝났거나 아직 안 가져왔으면 멈춘다. */
export function historyRefetchInterval(h: HistoryView | undefined): number | false {
  return h?.lastImport?.status === "running" ? 2000 : false;
}

/** 가설 후보 → 실험 만들기 주소. 묶음 A 와 정한 쿼리 이름(hypothesis, element)이다. */
export function experimentLink(c: HypothesisCandidate): string {
  return `/ab-tests/new?hypothesis=${encodeURIComponent(c.hypothesis)}&element=${c.element}`;
}

export async function historyJson<T>(url: string, method: "GET" | "POST" = "GET", body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "지난 광고를 처리하지 못했어요. 잠시 뒤 다시 해 주세요.");
  return data;
}
