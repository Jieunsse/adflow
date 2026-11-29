import { describe, expect, it } from "vitest";
import { ctrDiff, filterLearnings, NO_FILTER, otherRecordsOfSameElement, type Learning } from "./model";

const NOW = Date.parse("2026-11-19T00:00:00Z");

function l(id: string, over: Partial<Learning>): Learning {
  return { id, tournamentId: "t", roundIndex: 1, result: "challenger_won", status: "confirmed", createdAt: "2026-11-10T00:00:00Z", axis: "headline", ...over };
}

describe("filterLearnings", () => {
  const list = [
    l("a", { result: "challenger_won" }),
    l("b", { result: "champion_won", axis: "primary_text" }),
    l("c", { result: "no_difference", createdAt: "2026-01-01T00:00:00Z" }),
    l("d", { result: "unjudgeable" }),
  ];

  it("조건이 없으면 전부 남긴다", () => {
    expect(filterLearnings(list, NO_FILTER, NOW)).toHaveLength(4);
  });

  it("이김은 도전 소재가 이긴 것과 기준 소재가 이긴 것을 모두 포함한다", () => {
    expect(filterLearnings(list, { ...NO_FILTER, result: "won" }, NOW).map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("요소와 기간으로 거른다", () => {
    expect(filterLearnings(list, { ...NO_FILTER, axis: "primary_text" }, NOW).map((x) => x.id)).toEqual(["b"]);
    expect(filterLearnings(list, { ...NO_FILTER, period: "90" }, NOW).map((x) => x.id)).toEqual(["a", "b", "d"]);
  });
});

describe("otherRecordsOfSameElement", () => {
  it("같은 요소의 다른 기록을 최근 순으로, 보관한 것은 빼고 돌려준다", () => {
    const cur = l("cur", {});
    const all = [
      cur,
      l("old", { createdAt: "2026-05-01T00:00:00Z", result: "champion_won" }),
      l("new", { createdAt: "2026-11-15T00:00:00Z", result: "no_difference" }),
      l("arch", { status: "archived" }),
      l("other", { axis: "primary_text" }),
    ];
    expect(otherRecordsOfSameElement(all, cur).map((x) => x.id)).toEqual(["new", "old"]);
  });
});

describe("ctrDiff", () => {
  it("차이를 소수 첫째 자리로 돌려주고 값이 없으면 null", () => {
    expect(ctrDiff({ ctrA: 1.8, ctrB: 2.4 })).toBe(0.6);
    expect(ctrDiff({ ctrA: 1.8 })).toBeNull();
  });
});
