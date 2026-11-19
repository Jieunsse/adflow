// 마지막으로 고른 브랜드를 사람마다 서버에 기억한다 (기능명세 1.2). 값은 브랜드 id 또는 "all"(내 담당 브랜드 전체).

import type { NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const handle = (req: NextRequest) => proxy(req, "/me/active-brand");

export const GET = handle;
export const PUT = handle;
