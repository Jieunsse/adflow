// 가설 초안 생성 — Spring 이 부른다. server-side only.
// Gemini 호출은 챌린저 카피와 같은 길이다(Spring → Next 내부 호출). 근거가 되는 "배운 것"은 Spring 이 확정 기록에서
// 골라 보내고, 여기서는 그 번호를 초안에 되돌려 적게만 한다 — 번호가 실제 기록인지는 Spring 이 다시 확인한다.

import { NextRequest, NextResponse } from "next/server";
import { generateGeminiText } from "@/lib/gemini-client";
import { isInternalCall } from "@shared/lib/internal-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface Body {
  brandDescription?: string;
  productName: string;
  productDescription?: string;
  objective: string;
  element?: "headline" | "primary_text" | "image" | "cta"; // 없으면 초안마다 요소를 골라 돌려준다
  learnings: { id: string; sentence: string }[];
}

const ELEMENT_NAME: Record<NonNullable<Body["element"]>, string> = {
  headline: "헤드라인(광고 제목)",
  primary_text: "첫 문장(본문의 첫 줄)",
  image: "이미지",
  cta: "행동 유도 버튼",
};

export async function POST(req: NextRequest) {
  if (!isInternalCall(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const b = (await req.json()) as Body;

  const known = b.learnings.length
    ? b.learnings.map((l) => `- [${l.id}] ${l.sentence}`).join("\n")
    : "(아직 확정된 배운 것이 없어요)";
  const prompt = `
당신은 광고 실험을 설계하는 마케터입니다. 아래 정보로 "가설" 초안 3개를 쓰세요.
가설은 "무엇을 바꾸면 무엇이 어떻게 달라질 것이다"를 한 문장으로 쓴 것입니다.

[브랜드] ${b.brandDescription || "정보 없음"}
[상품] ${b.productName} ${b.productDescription || ""}
[광고 목표] ${b.objective}
${b.element
    ? `[이번에 바꿀 요소] ${ELEMENT_NAME[b.element]} — 이 요소 하나만 바꾸는 가설이어야 합니다.`
    : "[바꿀 요소] 정해지지 않았어요. 초안마다 headline, primary_text, image, cta 중 하나만 골라 element 에 적으세요."}

[이미 확정된 배운 것]
${known}

[규칙]
1. 3개는 서로 다른 생각이어야 합니다.
2. 한 개당 10자 이상 120자 이하, 해요체가 아닌 "~할 것이다" 형태의 한 문장.
3. 확정된 배운 것에서 힌트를 얻었으면 그 [번호]를 learningId 에 그대로 적으세요. 아니면 null.
4. 배운 것에 없는 내용을 있는 것처럼 쓰지 마세요.

아래 JSON 으로만 답하세요:
{"drafts":[{"statement":"...","learningId":null,"element":"headline"},{"statement":"...","learningId":null,"element":"image"},{"statement":"...","learningId":null,"element":"cta"}]}`.trim();

  const text = await generateGeminiText(prompt, { json: true });
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return NextResponse.json({ error: "Gemini 응답을 읽지 못했어요." }, { status: 502 });
  const parsed = JSON.parse(match[0]) as { drafts?: { statement?: string; learningId?: string | null; element?: string }[] };
  return NextResponse.json({ drafts: parsed.drafts ?? [] });
}
