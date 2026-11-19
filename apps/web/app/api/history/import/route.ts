// 지난 광고 다시 가져오기 (기능 9). 광고 계정과 토큰은 서버가 찾는다.

import type { NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const POST = (req: NextRequest) => proxy(req, "/history/import");
