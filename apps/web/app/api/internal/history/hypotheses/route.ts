// 지난 광고에서 첫 실험의 가설 후보를 만든다 — Spring 의 지난 광고 가져오기가 부른다. server-side only.
// Gemini 프롬프트를 Next 한 곳에 두려고 챌린저 카피와 같은 다리를 쓴다 (internal/creative/challenger 참고).

import { NextRequest, NextResponse } from "next/server";
import { generateGeminiText } from "@/lib/gemini-client";
import { isInternalCall } from "@shared/lib/internal-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface PastAdInput {
  headline: string;
  primaryText: string;
  ctr: number;
  spend: number;
}

export async function POST(req: NextRequest) {
  if (!isInternalCall(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { ads } = (await req.json()) as { ads: PastAdInput[] };
  const lines = ads
    .map((a, i) => `${i + 1}. 헤드라인: ${a.headline || "(없음)"} / 본문: ${a.primaryText || "(없음)"} / 클릭률 ${a.ctr}% / 쓴 금액 ${a.spend}원`)
    .join("\n");

  const prompt = `
당신은 Meta 광고 실험 설계자입니다. 아래는 한 광고 계정의 지난 12개월 광고입니다.
이 광고들을 보고 앞으로 시험해 볼 만한 가설 후보를 정확히 3개 만드세요.

[지난 광고]
${lines}

[규칙]
1. element 는 "headline" 또는 "primary_text" 둘 중 하나입니다. 헤드라인을 바꾸는 실험이면 headline, 본문이면 primary_text.
2. hypothesis 는 "○○을 시험해 볼 만해요" 형태의 한 문장, 100자 이내로 씁니다.
3. 광고 목록에 실제로 보이는 차이(문구 길이, 할인 표현, 숫자 사용 등)만 근거로 씁니다. 보이지 않는 이유를 지어내지 않습니다.
4. 원인을 단정하는 말("~ 때문에")은 쓰지 않습니다.
5. JSON 으로만 답하세요: {"candidates":[{"element":"headline","hypothesis":"..."}]}
`;

  const text = await generateGeminiText(prompt, { json: true });
  let parsed: { candidates?: unknown };
  try {
    parsed = JSON.parse(text) as { candidates?: unknown };
  } catch {
    return NextResponse.json({ candidates: [] });
  }
  return NextResponse.json({ candidates: Array.isArray(parsed.candidates) ? parsed.candidates : [] });
}
