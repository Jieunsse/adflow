// 고객사 진단서 파일 내려받기 (기능 14 진단 탭).

import { NextResponse, type NextRequest } from "next/server";
import { callBackend } from "@shared/lib/backend/call";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest, ctx: { params: Promise<{ clientId: string; fileId: string }> }) {
  const { clientId, fileId } = await ctx.params;
  const call = await callBackend(
    req,
    `/clients/${encodeURIComponent(clientId)}/diagnosis/files/${encodeURIComponent(fileId)}`,
  );
  if (!call.ok) return NextResponse.json({ error: call.message }, { status: call.status });
  if (!call.res.ok) return NextResponse.json({ error: "파일을 찾지 못했어요." }, { status: call.res.status });
  return new NextResponse(await call.res.arrayBuffer(), {
    status: 200,
    headers: {
      "content-type": "application/octet-stream",
      "content-disposition": call.res.headers.get("content-disposition") ?? "attachment",
      "cache-control": "private, no-store",
    },
  });
}
