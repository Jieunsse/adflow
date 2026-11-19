import { describe, expect, it } from "vitest";
import { canSave, expectedCost, hypothesisError, inferObjective, overRemaining, summaryLines } from "./experiment";

const ok = { product: "세럼", hypothesis: "헤드라인에 가격을 넣으면 클릭이 늘 것이다", element: "headline" as const, dailyBudget: 30000, days: 7 };

describe("실험 만들기 규칙", () => {
  it("네 줄이 다 차야 저장할 수 있다", () => {
    expect(canSave(ok)).toBe(true);
    expect(canSave({ ...ok, product: "" })).toBe(false);
    expect(canSave({ ...ok, hypothesis: "" })).toBe(false);
    expect(canSave({ ...ok, element: null })).toBe(false);
    expect(canSave({ ...ok, dailyBudget: 5000 })).toBe(false);
  });

  it("빈 가설에는 정해진 안내를 보여 준다", () => {
    expect(summaryLines({ ...ok, hypothesis: " " })[1].hint).toBe("무엇을 확인하려는지 한 줄만 적어 주세요.");
    expect(hypothesisError("짧아요")).toContain("10자 이상");
    expect(hypothesisError("가".repeat(121))).toContain("120자 이하");
  });

  it("예상 총비용이 남은 금액을 넘을 때만 경고한다", () => {
    expect(expectedCost(30000, 7)).toBe(210000);
    expect(overRemaining(210000, 200000)).toBe(true);
    expect(overRemaining(210000, 210000)).toBe(false);
    expect(overRemaining(210000, null)).toBe(false); // 계획이 없는 브랜드는 비교할 상한이 없다
  });

  it("계획의 목표 글을 광고 목표로 바꾼다", () => {
    expect(inferObjective("사이트 방문 유도")).toBe("traffic");
    expect(inferObjective("브랜드 인지도 올리기")).toBe("awareness");
    expect(inferObjective("알 수 없는 글")).toBe("traffic");
  });
});
