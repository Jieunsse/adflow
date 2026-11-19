// 소재 화면 (기능 2) — 기준·도전 소재와 브랜드 규칙 검사 결과를 읽고, 바꾸는 요소를 저장한다.

import type { NextRequest } from "next/server";
import { proxy } from "@shared/lib/backend/stores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export const GET = async (req: NextRequest, { params }: Ctx) =>
  proxy(req, `/experiments/${encodeURIComponent((await params).id)}/creative`);
export const POST = async (req: NextRequest, { params }: Ctx) =>
  proxy(req, `/experiments/${encodeURIComponent((await params).id)}/creative`);
