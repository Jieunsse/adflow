// 실험 만들기 화면이 읽는 값 (기능 1). 백엔드 응답을 그대로 흘려보낸다.

import type { NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = (req: NextRequest) => proxy(req, "/experiments/bundles");
