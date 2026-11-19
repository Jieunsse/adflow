// 고객 설정 › 로그인 방법 (기능명세 11-0-1). 고객 역할 검사는 서버가 한다.

import type { NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const handle = (req: NextRequest) => proxy(req, "/portal/login-methods");

export const GET = handle;
export const PUT = handle;
export const DELETE = handle;
