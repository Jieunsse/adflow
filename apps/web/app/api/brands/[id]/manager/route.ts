// 브랜드 담당 직원 정하기. 팀장만 할 수 있고, 검사는 서버가 한다 (정책서 5.2).

import type { NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return proxy(req, `/brands/${encodeURIComponent(id)}/manager`);
}
