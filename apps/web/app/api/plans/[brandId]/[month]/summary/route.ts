// 월간 계획 12-2 지난달 요약과 묶음 초안 읽기. 역할 검사는 서버가 한다.

import type { NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ brandId: string; month: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  const { brandId, month } = await ctx.params;
  return proxy(req, `/plans/${encodeURIComponent(brandId)}/${encodeURIComponent(month)}/summary`);
}
