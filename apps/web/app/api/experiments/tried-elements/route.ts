// 이미 "효과 없음"으로 끝난 바꾸는 요소 (정책서 9.2). 백엔드 응답을 그대로 흘려보낸다.

import type { NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = (req: NextRequest) => proxy(req, "/experiments/tried-elements");
