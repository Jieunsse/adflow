import { describe, expect, it } from "vitest";
import { clientSeatsLeft, isStaff } from "./brandMembers";

describe("clientSeatsLeft", () => {
  it("초대 중인 사람도 자리를 쓴다", () => {
    expect(clientSeatsLeft(1, 1)).toBe(1);
    expect(clientSeatsLeft(2, 1)).toBe(0);
    expect(clientSeatsLeft(3, 2)).toBe(0);
  });
});

describe("isStaff", () => {
  it("고객이 아니면 직원이다", () => {
    expect(isStaff("팀원·게재")).toBe(true);
    expect(isStaff("고객")).toBe(false);
  });
});
