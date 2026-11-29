// PR 제목·브랜치·본문 검사. 규칙 원본: docs/engineering/github-conventions.md 「본문 검사」.
const TYPES = ["feat", "fix", "refactor", "perf", "test", "docs", "style", "build", "ci", "chore", "revert"];
const ISSUE_REQUIRED = ["feat", "fix", "refactor", "perf", "test"];
const SCOPES = [
  "experiment", "launch", "learning", "plan", "report", "today", "notification", "brand", "client",
  "portal", "workspace", "auth", "meta", "design", "legacy", "infra", "ci",
];
// 영역 검사는 첫 일주일 경고만 띄우고 그 뒤 실패로 올린다.
const SCOPE_ENFORCED_FROM = new Date("2026-12-07T00:00:00+09:00");
const SECTIONS = ["요약", "결정 필요", "테스트 항목", "리뷰 위치", "롤백", "검증", "스크린샷", "상세"];
const BANNED = ["짚다", "짚어", "짚는", "끌어내", "끌어낸", "해당", "진행하", "진행했", "진행한", "수행하", "수행했", "수행한", "를 통해", "을 통해", "에 대해", "기반으로"];
const CHECKBOX = /^- \[( |x|X)\] 읽고 이해함\s*$/gm;

function stripComments(s) {
  return s.replace(/<!--[\s\S]*?-->/g, "");
}

function stripCode(s) {
  return s.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
}

function sections(body) {
  const out = {};
  const parts = stripComments(body).split(/^## +/m).slice(1);
  for (const p of parts) {
    const nl = p.indexOf("\n");
    const name = (nl < 0 ? p : p.slice(0, nl)).trim();
    out[name] = nl < 0 ? "" : p.slice(nl + 1).trim();
  }
  return out;
}

const isEmpty = (s) => !s || s.trim() === "" || s.trim() === "없음";

function countSentences(s) {
  const text = stripCode(s).replace(/\s+/g, " ").trim();
  if (!text) return 0;
  return text.split(/(?<=[.!?])\s+/).filter((x) => x.trim()).length;
}

/**
 * @param {{title: string, branch: string, base: string, body: string, files: string[], now?: Date}} pr
 * @returns {{errors: string[], warnings: string[], labels: {focus: boolean, discuss: boolean}}}
 */
function check(pr) {
  const errors = [];
  const warnings = [];
  const now = pr.now ?? new Date();
  const body = pr.body ?? "";

  const t = /^([a-z]+)(?:\(([^)]+)\))?: \S/.exec(pr.title);
  if (!t || !TYPES.includes(t[1])) {
    errors.push(`제목은 \`<종류>(<영역>): <한글 설명>\` 형식이어야 해요. 종류: ${TYPES.join(", ")}`);
  } else if (!t[2] || !SCOPES.includes(t[2])) {
    const msg = `제목의 영역 \`${t[2] ?? "(없음)"}\`이 목록에 없어요. 영역: ${SCOPES.join(", ")}`;
    (now >= SCOPE_ENFORCED_FROM ? errors : warnings).push(msg);
  }

  const b = /^([a-z]+)\/(.+)$/.exec(pr.branch);
  const branchOk =
    b &&
    TYPES.includes(b[1]) &&
    (/^auto-[a-z0-9-]+$/.test(b[2]) ||
      /^\d+-[a-z0-9-]+$/.test(b[2]) ||
      (!ISSUE_REQUIRED.includes(b[1]) && /^[a-z0-9-]+$/.test(b[2])));
  if (!branchOk) {
    errors.push("브랜치는 `<종류>/<이슈 번호>-<영어 설명>` 형식이어야 해요. docs·chore·ci·build·style은 이슈 번호를 빼도 돼요.");
  }

  const s = sections(body);
  for (const name of SECTIONS) {
    if (!(name in s)) errors.push(`본문에 「## ${name}」 칸이 없어요.`);
  }

  if ("요약" in s) {
    const n = countSentences(s["요약"]);
    if (n === 0) errors.push("요약이 비어 있어요. 두 문장으로 써 주세요.");
    else if (n > 2) errors.push(`요약은 두 문장까지예요. 지금 ${n}문장이에요.`);
  }

  let focus = false;
  if ("리뷰 위치" in s && !isEmpty(s["리뷰 위치"])) {
    const review = s["리뷰 위치"];
    const places = (review.match(/^### /gm) ?? []).length;
    const boxes = [...review.matchAll(CHECKBOX)];
    if (places > 3) errors.push(`리뷰 위치는 3곳까지예요. 지금 ${places}곳이에요.`);
    if (places === 0) errors.push("리뷰 위치는 곳마다 「### 파일:줄」 제목으로 적어요. 위험이 낮으면 「없음」만 남겨요.");
    if (boxes.length < places) errors.push("리뷰 위치마다 「- [ ] 읽고 이해함」 체크박스가 있어야 해요.");
    const unchecked = boxes.filter((m) => m[1] === " ").length;
    if (unchecked > 0) errors.push(`리뷰 위치 ${unchecked}곳을 아직 읽지 않았어요. 읽고 체크하면 다시 검사해요.`);
    focus = places > 0;
  }

  const discuss = "결정 필요" in s && !isEmpty(s["결정 필요"]);

  const prose = stripCode(stripComments(body));
  const found = BANNED.filter((w) => prose.includes(w));
  if (found.length) errors.push(`쓰지 않는 말이 있어요: ${found.join(", ")}. 실제로 하는 말로 바꿔 주세요.`);

  const webChanged = pr.files.some((f) => f.startsWith("apps/web/app/") || f.startsWith("apps/web/src/"));
  if (webChanged && "스크린샷" in s && isEmpty(s["스크린샷"])) {
    errors.push("웹 화면 코드가 바뀌었어요. 스크린샷 칸에 변경 전·후를 넣어 주세요.");
  }

  return { errors, warnings, labels: { focus, discuss } };
}

module.exports = { check };
