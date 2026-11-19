// 소재 화면의 동작 — AI 후보·다듬기(candidates), 검수 요청·완료·거두기. 역할 검사는 서버가 한다.

import { NextResponse, type NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ACTIONS = new Set(["candidates", "request-review", "complete-review", "withdraw-review"]);

export const POST = async (req: NextRequest, { params }: { params: Promise<{ id: string; action: string }> }) => {
  const { id, action } = await params;
  if (!ACTIONS.has(action)) return NextResponse.json({ error: "알 수 없는 동작이에요." }, { status: 404 });
  return proxy(req, `/experiments/${encodeURIComponent(id)}/creative/${action}`);
};
