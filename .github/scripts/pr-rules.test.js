// 실행: node --test .github/scripts/*.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { check } = require("./pr-rules.js");

const body = (over = {}) => {
  const s = {
    요약: "실험 상세에 남은 노출 수를 보여 줘요. 담당 직원이 판정까지 얼마나 남았는지 바로 알아요.",
    "결정 필요": "없음",
    "테스트 항목": "- 노출이 모자라면 남은 노출 수를 보여 준다",
    "리뷰 위치": "없음",
    롤백: "쉬움. 화면만 바뀌어요.",
    검증: "vitest 3개 통과",
    스크린샷: "| 전 | 후 |",
    상세: "<details></details>",
    ...over,
  };
  return Object.entries(s).map(([k, v]) => `## ${k}\n\n${v}\n`).join("\n") + "\nCloses #12\n";
};
const ok = { title: "feat(experiment): 남은 노출 수 보여 주기", branch: "feat/12-impression-left", base: "dev", files: ["apps/web/src/a.ts"], now: new Date("2026-12-10") };

test("양식을 모두 지킨 PR은 통과한다", () => {
  const r = check({ ...ok, body: body() });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.labels, { focus: false, discuss: false });
});

test("목록 밖 영역은 12월 7일 전에는 경고, 그 뒤에는 실패다", () => {
  const early = check({ ...ok, title: "feat(ab-test): x", now: new Date("2026-12-01"), body: body() });
  assert.equal(early.errors.length, 0);
  assert.equal(early.warnings.length, 1);
  const late = check({ ...ok, title: "feat(ab-test): x", body: body() });
  assert.equal(late.errors.length, 1);
});

test("feat 브랜치에 이슈 번호가 없으면 실패하고 docs 브랜치는 번호 없이 통과한다", () => {
  assert.equal(check({ ...ok, branch: "feat/impression-left", body: body() }).errors.length, 1);
  assert.equal(check({ ...ok, title: "docs(ci): x", branch: "docs/flow", body: body() }).errors.length, 0);
  assert.equal(check({ ...ok, title: "refactor(design): x", branch: "refactor/auto-lint-button", body: body() }).errors.length, 0);
});

test("빠진 칸과 세 문장 요약은 실패다", () => {
  const r = check({ ...ok, body: body({ 요약: "하나예요. 둘이에요. 셋이에요." }).replace("## 롤백", "## 되돌리기") });
  assert.equal(r.errors.length, 2);
});

test("리뷰 위치는 모두 체크해야 통과하고 중점 리뷰 라벨을 붙인다", () => {
  const place = (box) => "### `Launch.java:42`\n돈이 나가요.\n```java\npay();\n```\n- [" + box + "] 읽고 이해함\n";
  const unchecked = check({ ...ok, body: body({ "리뷰 위치": place(" ") }) });
  assert.equal(unchecked.errors.length, 1);
  assert.equal(unchecked.labels.focus, true);
  assert.deepEqual(check({ ...ok, body: body({ "리뷰 위치": place("x") }) }).errors, []);
  assert.equal(check({ ...ok, body: body({ "리뷰 위치": place("x").repeat(4) }) }).errors.length, 1);
});

test("결정 필요에 항목이 있으면 논의 필요 라벨을 붙인다", () => {
  assert.equal(check({ ...ok, body: body({ "결정 필요": "- 상한을 넘으면 멈출지 경고만 할지" }) }).labels.discuss, true);
});

test("금지어는 실패이고 코드 안의 글자는 세지 않는다", () => {
  assert.equal(check({ ...ok, body: body({ 검증: "API를 통해 확인했어요." }) }).errors.length, 1);
  assert.deepEqual(check({ ...ok, body: body({ 검증: "`해당` 변수 이름" }) }).errors, []);
});

test("웹 화면 코드가 바뀌었는데 스크린샷이 없음이면 실패다", () => {
  assert.equal(check({ ...ok, body: body({ 스크린샷: "없음" }) }).errors.length, 1);
  assert.deepEqual(check({ ...ok, files: ["apps/api/A.java"], body: body({ 스크린샷: "없음" }) }).errors, []);
});
