// 승인 화면 탭 세 개의 내용 (기능 7-1). ?scope=mine 이면 내가 담당하는 브랜드만.

import type { NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = (req: NextRequest) => proxy(req, "/experiments/approvals");
