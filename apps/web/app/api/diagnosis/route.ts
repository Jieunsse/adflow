// 첫 화면의 무료 진단 신청(로그인 전). 백엔드에 내부 시크릿을 실어 넘기고, 검증 문구({"error"})를 그대로 돌려준다.

import { NextResponse, type NextRequest } from "next/server";
import { backendBaseUrl, internalSecret } from "@shared/lib/backend/client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const base = backendBaseUrl();
  const secret = internalSecret();
  if (!base || !secret) {
    return NextResponse.json({ error: "지금은 신청을 받을 수 없어요. 카카오톡 채널로 문의해 주세요." }, { status: 503 });
  }
  const body = await req.json().catch(() => ({}));
  try {
    const res = await fetch(`${base}/internal/diagnosis-requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Internal-Secret": secret },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: "서버에 닿지 않았어요. 잠시 뒤 다시 신청해 주세요." }, { status: 503 });
  }
}
