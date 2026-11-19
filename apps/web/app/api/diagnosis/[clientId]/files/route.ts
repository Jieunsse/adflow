// 고객사 진단서 파일 올리기 (기능 14 진단 탭). 파일 본문을 그대로 Spring 에 넘긴다.
// 목록·가져오기는 /api/clients/{id}/diagnosis... 가 맡는다.

import { NextResponse, type NextRequest } from "next/server";
import { callBackend } from "@shared/lib/backend/call";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest, ctx: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await ctx.params;
  const name = req.nextUrl.searchParams.get("name") ?? "";
  const call = await callBackend(
    req,
    `/clients/${encodeURIComponent(clientId)}/diagnosis/files?name=${encodeURIComponent(name)}`,
    { method: "POST", body: await req.arrayBuffer(), contentType: "application/octet-stream" },
  );
  if (!call.ok) return NextResponse.json({ error: call.message }, { status: call.status });
  return new NextResponse(await call.res.text(), {
    status: call.res.status,
    headers: { "content-type": call.res.headers.get("content-type") ?? "application/json" },
  });
}
