import { describe, expect, it } from "vitest";
import { filterBrands, personName, readinessDone, splitForPicker, type BrandOverview } from "./brandOverview";

const base: BrandOverview = {
  id: "a", name: "A", managerEmail: null, mine: false,
  adAccountReady: false, profileReady: false, rulesReady: false, planReady: false,
  activeExperiments: 0, pendingApprovals: 0,
};
const items: BrandOverview[] = [
  { ...base, id: "1", mine: true },
  { ...base, id: "2" },
  { ...base, id: "3", mine: true },
];

describe("splitForPicker", () => {
  it("내 담당 브랜드를 먼저, 나머지를 뒤에 둔다", () => {
    const { mine, others } = splitForPicker(items);
    expect(mine.map((b) => b.id)).toEqual(["1", "3"]);
    expect(others.map((b) => b.id)).toEqual(["2"]);
  });
});

describe("filterBrands", () => {
  const stage = (id: string) => (id === "3" ? ("ended" as const) : undefined);
  it("내 담당은 종료된 브랜드를 뺀다", () => {
    expect(filterBrands(items, "mine", stage).map((b) => b.id)).toEqual(["1"]);
  });
  it("전체도 종료된 브랜드를 뺀다", () => {
    expect(filterBrands(items, "all", stage).map((b) => b.id)).toEqual(["1", "2"]);
  });
  it("종료됨은 종료된 브랜드만 보인다", () => {
    expect(filterBrands(items, "ended", stage).map((b) => b.id)).toEqual(["3"]);
  });
});

describe("readinessDone / personName", () => {
  it("끝난 시작 준비 항목을 센다", () => {
    expect(readinessDone({ ...base, adAccountReady: true, rulesReady: true })).toBe(2);
  });
  it("담당이 없으면 안내 문구를 준다", () => {
    expect(personName(null)).toBe("담당 직원 없음");
    expect(personName("kim@x.com")).toBe("kim");
  });
});
