// 직접 넣은 광고 계정 번호를 저장하기 전에 확인한다 (기능명세 10-3). 서버에는 직원의 Meta 토큰이 없어서 여기서 한다.

import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { resolveAccessToken, resolveAdAccountId } from "@/lib/env";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const GRAPH = "https://graph.facebook.com/v20.0";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const raw = (req.nextUrl.searchParams.get("adAccountId") ?? "").trim().replace(/^act_/, "");
  if (!session?.accessToken) return NextResponse.json({ error: "Meta 로그인이 필요해요. 다시 로그인해 주세요." }, { status: 401 });
  if (!/^\d{5,20}$/.test(raw)) {
    return NextResponse.json({ error: "광고 계정 번호는 숫자만 넣어 주세요." }, { status: 400 });
  }
  const id = `act_${raw}`;
  const res = await fetch(
    `${GRAPH}/${encodeURIComponent(resolveAdAccountId(id))}?fields=id,name,currency&access_token=${resolveAccessToken(session.accessToken)}`,
  ).catch(() => null);
  if (!res?.ok) {
    return NextResponse.json(
      { error: "이 광고 계정에 접근할 수 없어요. 고객이 파트너 공유를 마쳤는지 확인해 주세요." },
      { status: 403 },
    );
  }
  const data = (await res.json()) as { name?: string; currency?: string };
  return NextResponse.json({ id, name: data.name ?? id, currency: data.currency ?? "" });
}
