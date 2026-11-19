// 고객 초대 만들기·목록 (기능 11). 권한 검사는 서버가 한다.

import type { NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const handle = (req: NextRequest) => proxy(req, "/workspace/invites");

export const GET = handle;
export const POST = handle;
