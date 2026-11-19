// 소재 검수 설정 — 본인 검수 허용 (정책서 9.6). 바꾸는 것은 팀장만, 서버가 검사한다.

import type { NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = (req: NextRequest) => proxy(req, "/experiments/review-settings");
export const PUT = (req: NextRequest) => proxy(req, "/experiments/review-settings");
