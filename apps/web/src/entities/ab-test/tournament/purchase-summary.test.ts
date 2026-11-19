import { describe, expect, it } from "vitest";
import { purchaseCell } from "./purchase-summary";

describe("purchaseCell", () => {
  it("값이 없으면 줄표", () => {
    expect(purchaseCell(undefined)).toEqual({ purchases: "—", roas: "—", cpa: "—" });
    expect(purchaseCell({ ctr: 1, impressions: 1, clicks: 1, spend: 1 }).purchases).toBe("—");
  });
  it("구매가 있으면 ROAS 와 구매당 비용을 계산한다", () => {
    const c = purchaseCell({ ctr: 1, impressions: 1000, clicks: 10, spend: 50000, purchases: 5, purchaseValue: 150000 });
    expect(c).toEqual({ purchases: "5건", roas: "3.00배", cpa: "10,000원" });
  });
  it("구매 0건이면 0건만", () => {
    expect(purchaseCell({ ctr: 1, impressions: 1, clicks: 1, spend: 100, purchases: 0 })).toEqual({ purchases: "0건", roas: "—", cpa: "—" });
  });
});
