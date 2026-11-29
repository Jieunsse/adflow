import type { AdKpi } from "@entities/insights/ab-verdict";

export type PurchaseCell = { purchases: string; roas: string; cpa: string };

const EMPTY = "—";

// 구매 수·ROAS·구매당 비용 (정책서 8.2). 승패에 쓰지 않는 참고 값이라 Meta 가 구매를 세지 않았으면 비운다.
export function purchaseCell(k: AdKpi | undefined): PurchaseCell {
  const n = k?.purchases ?? 0;
  if (!k || n <= 0) return { purchases: k?.purchases === undefined ? EMPTY : "0건", roas: EMPTY, cpa: EMPTY };
  const value = k.purchaseValue ?? 0;
  return {
    purchases: `${n.toLocaleString("ko-KR")}건`,
    roas: k.spend > 0 && value > 0 ? `${(value / k.spend).toFixed(2)}배` : EMPTY,
    cpa: `${Math.round(k.spend / n).toLocaleString("ko-KR")}원`,
  };
}
