// 게재 요청 전 검사에서 처음 걸린 항목 (정책서 11.1). 통과하면 failure 가 null.

import type { NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) =>
  proxy(req, `/stores/tournaments/${encodeURIComponent((await params).id)}/launch-check`);
