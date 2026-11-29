import { describe, expect, it } from "vitest";
import { experimentLink, historyRefetchInterval, type HistoryView } from "./model";

const view = (status: "running" | "done" | "failed"): HistoryView => ({
  lastImport: { id: "h", adAccountId: "act_1", status, startedAt: "2026-11-19T00:00:00Z" },
  ads: [],
  candidates: [],
});

describe("historyRefetchInterval", () => {
  it("가져오는 중일 때만 다시 읽는다", () => {
    expect(historyRefetchInterval(view("running"))).toBe(2000);
    expect(historyRefetchInterval(view("done"))).toBe(false);
    expect(historyRefetchInterval(undefined)).toBe(false);
  });
});

describe("experimentLink", () => {
  it("가설과 요소를 실험 만들기 쿼리로 넘긴다", () => {
    expect(experimentLink({ element: "primary_text", hypothesis: "숫자를 넣은 본문 & 할인" })).toBe(
      "/ab-tests/new?hypothesis=%EC%88%AB%EC%9E%90%EB%A5%BC%20%EB%84%A3%EC%9D%80%20%EB%B3%B8%EB%AC%B8%20%26%20%ED%95%A0%EC%9D%B8&element=primary_text",
    );
  });
});
