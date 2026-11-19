import { describe, expect, it } from "vitest";
import { underlineSegments, type RuleViolation } from "./creative-api";

const v = (start: number, end: number): RuleViolation => ({ rule: "금지어", severity: "block", field: "headline", start, end, message: "m" });

describe("underlineSegments", () => {
  it("어긴 구간만 bad 로 나눈다", () => {
    expect(underlineSegments("최고의 세럼", [v(0, 2)], "headline")).toEqual([
      { text: "최고", bad: true },
      { text: "의 세럼", bad: false },
    ]);
  });
  it("위치 없는 규칙이나 다른 칸은 무시한다", () => {
    expect(underlineSegments("안녕", [{ ...v(0, 1), field: "primary_text" }], "headline")).toEqual([{ text: "안녕", bad: false }]);
  });
});
