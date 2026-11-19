// 판정 불가 실험의 제안 — 기간 늘리기, 하루 예산 늘리기 (기능 3). 금액은 서버가 계산한다.

import type { NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return proxy(req, `/stores/tournaments/${encodeURIComponent(id)}/suggestions`);
}
