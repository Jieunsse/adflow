"use client";

// 구성원·역할 (기능 11, 정책서 5.3). 서버의 /workspace/members 를 쓴다. 역할을 바꾸고 내보내는 일은 팀장만 하고,
// 서버가 다시 확인한다. 고객 초대는 브랜드 정보 › 담당 탭에서 한다.

import { useState } from "react";
import { useSession } from "next-auth/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Icon from "@shared/ui/Icon";
import { Button } from "@shared/ui/Button";
import { Card } from "@shared/ui/Card";
import { Select } from "@shared/ui/Select";
import { useToast } from "@shared/ui/Toast";
import { cn } from "@shared/lib/cn";
import { fetchMembers, membersKey, removeMember, type MemberRow } from "@features/brand-profile/model/brandMembers";

const STAFF_ROLES = ["팀장", "팀원·게재", "팀원·검토"] as const;
const ROLE_DESC: Record<string, string> = { "팀장": "모든 권한", "팀원·게재": "생성, 검토, 게재", "팀원·검토": "생성, 검토 (게재 ✗)", "고객": "고객 화면만" };

// 화면에 보여 줄 역할 이름. 값("팀원·게재" 등)은 그대로 둔다.
const ROLE_NAME: Record<string, string> = { "팀원·게재": "게재 담당 팀원", "팀원·검토": "검토 담당 팀원" };
const roleName = (r: string) => ROLE_NAME[r] ?? r;

function roleDotClass(role: "owner" | "launcher" | "reviewer"): string {
  const base = "w-1.5 h-1.5 rounded-full flex-none inline-block";
  const colors = { owner: "bg-[var(--w-accent-violet)]", launcher: "bg-[var(--w-primary-normal)]", reviewer: "bg-[var(--w-fg-alternative)]" };
  return `${base} ${colors[role]}`;
}

async function saveMember(email: string, role: string): Promise<void> {
  const res = await fetch("/api/workspace/members", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, role }) });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? "저장하지 못했어요. 잠시 뒤 다시 해 주세요.");
  }
}

const input = "rounded-lg border border-[var(--w-line-normal)] bg-[var(--w-bg-elevated)] p-3 text-[14px] font-medium";

export default function MembersPage() {
  const { data: session } = useSession();
  const qc = useQueryClient();
  const toast = useToast();
  const isLead = session?.role === "팀장";
  const myEmail = session?.user?.email ?? "";
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("팀원·게재");
  const [error, setError] = useState<string | null>(null);

  const q = useQuery({ queryKey: membersKey, queryFn: fetchMembers });
  const members: MemberRow[] = q.data ?? [];
  const done = () => { setError(null); void qc.invalidateQueries({ queryKey: membersKey }); };
  const onError = (e: Error) => setError(e.message);
  const save = useMutation({ mutationFn: ({ e, r }: { e: string; r: string }) => saveMember(e, r), onSuccess: () => { done(); toast("저장했어요"); }, onError });
  const remove = useMutation({ mutationFn: removeMember, onSuccess: () => { done(); toast("내보냈어요"); }, onError });

  return (
    <div className="px-12 py-9 pb-16 max-w-[1280px] w-full mx-auto flex flex-col gap-7" data-screen-label="구성원">
      <div>
        <span className="font-semibold text-[11px] leading-[1.45] tracking-[0.04em] uppercase text-[var(--w-fg-neutral)]">구성원</span>
        <h1 className="m-0 mt-1 font-bold text-[28px] leading-[1.25] tracking-[-0.024em] text-[var(--w-fg-strong)]">구성원</h1>
        <p className="font-medium text-[14px] leading-[1.5] text-[var(--w-fg-neutral)] mt-1.5 mb-0">
          {members.length}명이 함께 광고를 운영해요. 한 사람은 한 워크스페이스에만 속해요. 고객 초대는 브랜드 정보의 담당 탭에서 해요.
        </p>
      </div>

      {isLead && (
        <Card className="p-5 flex flex-col gap-3">
          <h2 className="m-0 font-bold text-[16px] text-[var(--w-fg-strong)]">직원 추가하기</h2>
          <div className="flex flex-wrap gap-2">
            <label className="sr-only" htmlFor="staff-email">직원 이메일</label>
            <input id="staff-email" type="email" className={cn(input, "flex-1 min-w-[240px]")} placeholder="직원 이메일" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Select
              aria-label="역할"
              value={role}
              onChange={setRole}
              options={STAFF_ROLES.filter((r) => r !== "팀장").map((r) => ({ value: r, label: roleName(r) }))}
            />
            <Button variant="primary" type="button" disabled={!email || save.isPending} onClick={() => save.mutate({ e: email, r: role }, { onSuccess: () => setEmail("") })}>추가하기</Button>
          </div>
          <p className="m-0 text-[12px] text-[var(--w-fg-neutral)]">추가한 이메일로 안내 메일을 보내요. 그 이메일의 Facebook 계정으로 로그인하면 들어올 수 있어요.</p>
        </Card>
      )}
      {error && <p role="alert" className="m-0 text-[13px] text-[var(--w-status-negative)]">{error}</p>}
      {q.isError && <p role="alert" className="m-0 text-[13px] text-[var(--w-status-negative)]">구성원을 불러오지 못했어요. 새로고침해 주세요.</p>}

      <Card className="p-0 overflow-hidden">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              {["이메일", "역할", "합류일", ""].map((h) => (
                <th key={h} className="px-4 py-2.5 font-semibold text-[12px] leading-none text-[var(--w-fg-neutral)] border-b border-[var(--w-line-alternative)] text-left">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const isMe = m.email === myEmail;
              const editable = isLead && !isMe && m.role !== "고객";
              return (
                <tr key={m.email}>
                  <td className="px-4 py-3 border-b border-[var(--w-line-alternative)] font-semibold text-[14px] text-[var(--w-fg-strong)]">
                    {m.email} {isMe && <span className="font-bold text-[10px] bg-[var(--w-fg-strong)] text-[var(--w-bg-elevated)] py-[3px] px-1.5 rounded-[4px]">나</span>}
                  </td>
                  <td className="px-4 py-3 border-b border-[var(--w-line-alternative)]">
                    {editable ? (
                      <Select
                        size="sm"
                        aria-label={`${m.email} 역할`}
                        value={m.role}
                        disabled={save.isPending}
                        onChange={(r) => save.mutate({ e: m.email, r })}
                        options={STAFF_ROLES.map((r) => ({ value: r, label: roleName(r) }))}
                      />
                    ) : (
                      <span className="font-semibold text-[13px]">{roleName(m.role)}</span>
                    )}
                    <span className="block font-medium text-[11px] text-[var(--w-fg-neutral)]">{ROLE_DESC[m.role]}</span>
                  </td>
                  <td className="px-4 py-3 border-b border-[var(--w-line-alternative)] font-medium text-[13px] text-[var(--w-fg-neutral)]">{new Date(m.joinedAt).toLocaleDateString("ko-KR")}</td>
                  <td className="px-4 py-3 border-b border-[var(--w-line-alternative)] text-right">
                    {isLead && !isMe && (
                      <Button variant="ghost" size="sm" type="button" disabled={remove.isPending} onClick={() => remove.mutate(m.email)}>
                        <Icon name="logout" size={14} /> 내보내기
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
            {q.isSuccess && members.length === 0 && (
              <tr><td colSpan={4} className="px-4 py-6 text-[13px] text-[var(--w-fg-neutral)]">아직 구성원이 없어요.</td></tr>
            )}
          </tbody>
        </table>
      </Card>

      <div style={{ marginTop: 28 }}>
        <PermissionMatrix />
      </div>
    </div>
  );
}

const PERM_ROWS: { label: string; o: "y" | "n"; l: "y" | "n"; r: "y" | "n"; note?: string; highlight?: boolean }[] = [
  { label: "캠페인 생성과 편집", o: "y", l: "y", r: "y" },
  { label: "검토와 코멘트", o: "y", l: "y", r: "y" },
  { label: "게재와 승인", o: "y", l: "y", r: "n", note: "검토 요청만", highlight: true },
  { label: "집행 중 캠페인 제어", o: "y", l: "y", r: "n" },
  { label: "성과 조회", o: "y", l: "y", r: "y" },
  { label: "소재 라이브러리", o: "y", l: "y", r: "y" },
  { label: "멤버 관리", o: "y", l: "n", r: "n" },
  { label: "Meta 광고 계정 연결", o: "y", l: "n", r: "n" },
  { label: "워크스페이스 설정", o: "y", l: "n", r: "n" },
];

function PermissionMatrix() {
  return (
    <Card className="p-0 overflow-hidden">
      <div style={{ padding: "20px 24px 14px", borderBottom: "1px solid var(--w-line-alternative)" }}>
        <h3 className="font-bold text-[17px] leading-[1.3] tracking-[-0.012em] text-[var(--w-fg-strong)] m-0 mb-1">역할별 권한 안내</h3>
        <p className="font-medium text-[13px] leading-[1.5] text-[var(--w-fg-neutral)] mt-1 mb-0">각 역할이 어떤 작업을 할 수 있는지 확인하세요. &ldquo;게재&rdquo;는 실제 Meta에 광고를 올리는 행위예요.</p>
      </div>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className="text-left tracking-[0.06em] uppercase text-[11px] px-3.5 py-3.5 font-semibold leading-none text-[var(--w-fg-neutral)] border-b border-[var(--w-line-alternative)] bg-[var(--w-bg-alternative)]">권한 항목</th>
            <th className="text-center px-3.5 py-3.5 font-semibold text-[12px] leading-none text-[var(--w-fg-neutral)] tracking-[0.04em] border-b border-[var(--w-line-alternative)] bg-[var(--w-bg-alternative)]">
              <span className="inline-flex items-center gap-[7px] font-semibold text-[13px] leading-none text-[var(--w-fg-strong)] tracking-[-0.003em] normal-case">
                <span className={roleDotClass("owner")} />팀장
              </span>
            </th>
            <th className="text-center px-3.5 py-3.5 font-semibold text-[12px] leading-none text-[var(--w-fg-neutral)] tracking-[0.04em] border-b border-[var(--w-line-alternative)] bg-[var(--w-bg-alternative)]">
              <span className="inline-flex items-center gap-[7px] font-semibold text-[13px] leading-none text-[var(--w-fg-strong)] tracking-[-0.003em] normal-case">
                <span className={roleDotClass("launcher")} />게재 담당 팀원
              </span>
            </th>
            <th className="text-center px-3.5 py-3.5 font-semibold text-[12px] leading-none text-[var(--w-fg-neutral)] tracking-[0.04em] border-b border-[var(--w-line-alternative)] bg-[var(--w-bg-alternative)]">
              <span className="inline-flex items-center gap-[7px] font-semibold text-[13px] leading-none text-[var(--w-fg-strong)] tracking-[-0.003em] normal-case">
                <span className={roleDotClass("reviewer")} />검토 담당 팀원
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {PERM_ROWS.map((r, i) => (
            <tr
              key={i}
              className={r.highlight ? "bg-[linear-gradient(90deg,rgba(0,102,255,0.04),transparent_40%)] dark:bg-[linear-gradient(90deg,rgba(0,102,255,0.10),transparent_40%)]" : undefined}
            >
              <td className={cn("px-3.5 py-3.5 border-b border-[var(--w-line-alternative)] font-semibold text-[13px] leading-[1.4] text-[var(--w-fg-strong)]", i === PERM_ROWS.length - 1 && "border-b-0")}>
                {r.label}
                {r.highlight && (
                  <span className="ml-2 font-semibold text-[11px] leading-none [font-family:var(--w-font-mono)] text-[var(--w-primary-press)] bg-[var(--w-primary-soft)] py-[3px] px-1.5 rounded-[4px] tracking-[0.04em]">CORE</span>
                )}
              </td>
              <PermCell v={r.o} last={i === PERM_ROWS.length - 1} />
              <PermCell v={r.l} last={i === PERM_ROWS.length - 1} />
              <PermCell v={r.r} note={r.note} last={i === PERM_ROWS.length - 1} />
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function PermCell({ v, note, last }: { v: "y" | "n"; note?: string; last?: boolean }) {
  const tdClass = cn("px-3.5 py-3.5 border-b border-[var(--w-line-alternative)] text-center align-top", last && "border-b-0");
  if (v === "y") {
    return (
      <td className={tdClass}>
        <span className="inline-grid place-items-center w-[22px] h-[22px] rounded-[6px] bg-[rgba(0,191,64,0.12)] text-[var(--w-status-positive)] dark:bg-[rgba(73,229,125,0.16)] dark:text-[#49e57d]">
          <Icon name="check" size={13} strokeWidth={3} />
        </span>
      </td>
    );
  }
  return (
    <td className={tdClass}>
      <span className="inline-grid place-items-center w-[22px] h-[22px] rounded-[6px] bg-[var(--w-bg-alternative)] text-[var(--w-fg-alternative)] dark:bg-[rgba(255,255,255,0.06)]">
        <Icon name="x" size={12} strokeWidth={2.5} />
      </span>
      {note && <div className="font-medium text-[11px] leading-[1.3] text-[var(--w-fg-alternative)] mt-1">{note}</div>}
    </td>
  );
}
