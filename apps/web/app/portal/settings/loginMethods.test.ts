import { describe, expect, it } from "vitest";
import { canDisconnect } from "./loginMethods";

describe("canDisconnect", () => {
  const none = { email: false, kakao: false, google: false, facebook: false };
  it("하나만 남았으면 끊을 수 없다", () => {
    expect(canDisconnect({ ...none, google: true })).toBe(false);
  });
  it("둘 이상이면 끊을 수 있다", () => {
    expect(canDisconnect({ ...none, google: true, kakao: true })).toBe(true);
  });
});
