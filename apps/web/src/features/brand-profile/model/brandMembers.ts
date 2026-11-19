// 브랜드 상세 › 담당 탭이 쓰는 서버 호출과 규칙 (기능 10-2, 11).

export interface MemberRow { email: string; role: string; joinedAt: string; brandProfileId: string | null }
export interface InviteRow { id: string; email: string; brandProfileId: string; createdAt: string; expiresAt: string }

export const MAX_CLIENTS = 3;

export const membersKey = ["workspace-members"] as const;
export const invitesKey = (brandId: string) => ["workspace-invites", brandId] as const;

async function json<T>(res: Response): Promise<T> {
  if (!res.ok || res.redirected) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? "요청을 처리하지 못했어요. 잠시 뒤 다시 해 주세요.");
  }
  return (await res.json()) as T;
}

export async function fetchMembers(): Promise<MemberRow[]> {
  return (await json<{ items: MemberRow[] }>(await fetch("/api/workspace/members"))).items;
}

export async function fetchInvites(brandId: string): Promise<InviteRow[]> {
  return (await json<{ items: InviteRow[] }>(await fetch(`/api/workspace/invites?brandProfileId=${encodeURIComponent(brandId)}`))).items;
}

export async function sendInvite(brandId: string, email: string): Promise<void> {
  await json(await fetch("/api/workspace/invites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, brandProfileId: brandId }) }));
}

export async function cancelInvite(id: string): Promise<void> {
  await json(await fetch(`/api/workspace/invites/${encodeURIComponent(id)}`, { method: "DELETE" }));
}

export async function removeMember(email: string): Promise<void> {
  await json(await fetch(`/api/workspace/members?email=${encodeURIComponent(email)}`, { method: "DELETE" }));
}

export async function assignManager(brandId: string, email: string): Promise<void> {
  await json(await fetch(`/api/brands/${encodeURIComponent(brandId)}/manager`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }));
}

/** 자리가 남았는지. 초대 중인 사람도 센다 (정책서 5.3). */
export function clientSeatsLeft(clients: number, pendingInvites: number): number {
  return Math.max(0, MAX_CLIENTS - clients - pendingInvites);
}

export function isStaff(role: string): boolean {
  return role !== "고객";
}
