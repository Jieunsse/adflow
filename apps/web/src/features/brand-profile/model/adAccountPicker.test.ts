import { describe, expect, it } from "vitest";
import { accountOptions, normalizeAdAccountId } from "./adAccountPicker";

describe("accountOptions", () => {
  const accounts = [{ id: "act_1", name: "A" }, { id: "act_2", name: "B" }];
  const links = [{ brandId: "b1", adAccountId: "act_1" }, { brandId: "b2", adAccountId: "act_2" }];
  it("다른 브랜드에 연결된 계정은 어느 브랜드인지 알려 준다", () => {
    const o = accountOptions(accounts, links, "b1", (id) => `브랜드${id}`);
    expect(o[0].linkedTo).toBeUndefined();
    expect(o[1].linkedTo).toBe("브랜드b2");
  });
});

describe("normalizeAdAccountId", () => {
  it("번호와 act_ 번호를 같은 형태로 만든다", () => {
    expect(normalizeAdAccountId(" 123456 ")).toBe("act_123456");
    expect(normalizeAdAccountId("act_123456")).toBe("act_123456");
  });
  it("숫자가 아니면 거절한다", () => {
    expect(normalizeAdAccountId("abc")).toBeNull();
    expect(normalizeAdAccountId("12")).toBeNull();
  });
});
