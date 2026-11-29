// ADR-038 — 실 유저 토너먼트 단건 조회·종료. 소유 검증 후 진행.

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { withRouteHandler } from "@/lib/route-handler";
import { tournamentStore, editOnBackend, isInMyWorkspace } from "@entities/ab-test/tournament/real";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function ownerGuardedTournament(req: NextRequest, id: string) {
  const session = await getServerSession(authOptions);
  if (!session || session.browseMode || !session.accessToken || !session.adAccountId || !session.pageId) {
    return { error: NextResponse.json({ error: "Meta 광고 계정과 페이지 연결이 필요해요." }, { status: 409 }) };
  }
  const t = await tournamentStore.get(id);
  if (!t || !(await isInMyWorkspace(req, id))) {
    return { error: NextResponse.json({ error: "토너먼트를 찾을 수 없어요." }, { status: 404 }) };
  }
  return { tournament: t };
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const guard = await ownerGuardedTournament(req, id);
  if (guard.error) return guard.error;
  return NextResponse.json({ tournament: guard.tournament });
}

// 조기 종료(endTournament).
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const guard = await ownerGuardedTournament(req, id);
  if (guard.error) return guard.error;
  return withRouteHandler(true, "", async () => {
    await editOnBackend(id, "end");
    return NextResponse.json({ ok: true });
  });
}
