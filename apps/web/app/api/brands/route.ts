// 브랜드 연결 목록 — 어느 광고 계정이 어느 브랜드에 연결됐는지 (기능명세 10-3).

import type { NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = (req: NextRequest) => proxy(req, "/brands");
