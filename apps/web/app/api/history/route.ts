// 브랜드의 과거 기록 (기능 9). ?brandProfileId= 를 그대로 넘긴다.

import type { NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = (req: NextRequest) => proxy(req, "/history");
