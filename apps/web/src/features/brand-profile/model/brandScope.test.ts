import { describe, expect, it } from "vitest";
import { supportsAllBrands } from "./brandScope";

describe("supportsAllBrands", () => {
  it("오늘 할 일, 광고 승인 대기, 작업 시간 탭에서만 전체를 고를 수 있다", () => {
    expect(supportsAllBrands("/dashboard")).toBe(true);
    expect(supportsAllBrands("/approvals")).toBe(true);
    expect(supportsAllBrands("/clients/time")).toBe(true);
  });
  it("다른 화면은 브랜드 하나씩만 본다", () => {
    expect(supportsAllBrands("/clients")).toBe(false);
    expect(supportsAllBrands("/ab-tests")).toBe(false);
    expect(supportsAllBrands("/dashboardx")).toBe(false);
  });
});
