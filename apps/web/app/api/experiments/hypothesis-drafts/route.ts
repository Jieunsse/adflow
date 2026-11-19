// 가설 초안 3개와 근거 (기능 1). 백엔드가 확정된 배운 것을 읽어 Gemini 에게 묻는다.

import type { NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const POST = (req: NextRequest) => proxy(req, "/experiments/hypothesis-drafts");
