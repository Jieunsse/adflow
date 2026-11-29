import js from "@eslint/js";
import globals from "globals";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

// 2026-07-26 까지 이 설정은 JS 5개(설정 파일·scripts)만 검사했다 — `app/`·`src/`·`lib/` 의 TS·TSX 는
// 한 번도 lint 를 지나간 적이 없다(ESLint 는 기본적으로 .ts/.tsx 를 대상에 넣지 않는다).
// next 설정을 얹어 525개 파일을 검사 대상으로 되돌린다.
//
// FlatCompat(@eslint/eslintrc)으로 얹으면 "Converting circular structure to JSON" 으로 터진다 —
// eslint-config-next 16 은 flat config 를 직접 내보내므로 그쪽을 쓴다. core-web-vitals 가
// next·next/typescript 를 이미 품고 있고, typescript 가 typescript-eslint recommended 를 더한다
// (create-next-app 기본 조합).
const config = [
  { ignores: [".next/**", "node_modules/**"] },
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    // js.configs.recommended 는 전에도 이 JS 파일들만 검사했다(TS 는 대상 밖이었으니).
    // 전역으로 얹으면 의도된 `catch {}` 24곳이 no-empty 로 걸린다 — 범위를 원래대로 둔다.
    files: ["**/*.{js,mjs,cjs}"],
    rules: js.configs.recommended.rules,
    languageOptions: {
      globals: { ...globals.node },
    },
  },
  {
    // 디자인 규칙 중 기계로 잡을 수 있는 네 가지. 지금 위반은 eslint-suppressions.json 기준선에 두고 줄여 간다
    // (docs/engineering/matt-pocock-flow.md 5절).
    files: ["app/**/*.{ts,tsx}", "src/**/*.{ts,tsx}"],
    ignores: ["**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": ["error", ...designRules()],
    },
  },
];

function designRules() {
  const color = /#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3}(?:[0-9a-fA-F]{2})?)?\b|rgba?\(/;
  const fontSize = /\btext-\[\d+(?:\.\d+)?(?:px|rem)\]/;
  const radius = /\brounded(?:-[trblse]{1,2})?-\[[^\]]+\]/;
  const both = (re, message) => [
    { selector: `Literal[value=${re}]`, message },
    { selector: `TemplateElement[value.raw=${re}]`, message },
  ];
  return [
    ...both(color, "색은 토큰(`--w-*`, shadcn 색 클래스)으로 써요. raw hex·rgba 는 쓰지 않아요."),
    ...both(fontSize, "글자 크기는 타입 스케일 클래스(`w-h1`~`w-caption`)로 써요. `text-[13.5px]` 같은 임의 크기는 쓰지 않아요."),
    ...both(radius, "둥글기는 단계 안의 값(`rounded`, `rounded-lg`, `rounded-xl`, `rounded-2xl`, 토큰)으로 써요."),
    { selector: "Property[key.name='boxShadow']", message: "그림자는 토큰(`--w-shadow-*`)으로 써요. 인라인 boxShadow 는 쓰지 않아요." },
  ];
}

export default config;
