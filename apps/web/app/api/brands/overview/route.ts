// 브랜드 목록·브랜드 고르기용 요약 (기능 10-1, 기능명세 1.2).

import type { NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = (req: NextRequest) => proxy(req, "/brands/overview");
