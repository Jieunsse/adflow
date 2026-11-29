import { describe, it, expect } from "vitest";
import { budgetUsagePct, formatMinutes } from "./BrandTable";

describe("BrandTable 계산", () => {
  it("승인된 상한이 없으면 사용률을 계산하지 않는다", () => {
    expect(budgetUsagePct({ monthSpend: 50_000, budgetCap: null })).toBeNull();
    expect(budgetUsagePct({ monthSpend: 50_000, budgetCap: 200_000 })).toBe(25);
  });
  it("작업 시간을 시간과 분으로 쓴다", () => {
    expect(formatMinutes(0)).toBe("0분");
    expect(formatMinutes(45)).toBe("45분");
    expect(formatMinutes(135)).toBe("2시간 15분");
    expect(formatMinutes(120)).toBe("2시간");
  });
});
