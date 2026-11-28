"use client";

// 브랜드 상세 › 담당 탭 (기능 10-2, 11). 담당 직원은 팀장만 바꾸고, 고객은 담당 직원과 팀장이 초대한다.

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@shared/ui/Button";
import { Select } from "@shared/ui/Select";
import { useToast } from "@shared/ui/Toast";
import { fetchBrandConnection } from "../model/brandConnection";
import { brandOverviewKey, personName } from "../model/brandOverview";
import {
  assignManager, cancelInvite, clientSeatsLeft, fetchInvites, fetchMembers, invitesKey, isStaff,
  MAX_CLIENTS, membersKey, removeMember, sendInvite,
} from "../model/brandMembers";

const input = "w-full rounded-lg border border-[var(--w-line-normal)] bg-[var(--w-bg-elevated)] p-3 text-[14px] font-medium";
const card = "rounded-xl border border-[var(--w-line-normal)] bg-[var(--w-bg-elevated)] p-5 flex flex-col gap-3";

export default function BrandManagerTab({ brandId, isLead }: { brandId: string; isLead: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);

  const connQ = useQuery({ queryKey: ["brand-connection", brandId], queryFn: () => fetchBrandConnection(brandId) });
  const membersQ = useQuery({ queryKey: membersKey, queryFn: fetchMembers });
  const invitesQ = useQuery({ queryKey: invitesKey(brandId), queryFn: () => fetchInvites(brandId), retry: false });

  const staff = (membersQ.data ?? []).filter((m) => isStaff(m.role));
  const clients = (membersQ.data ?? []).filter((m) => m.role === "고객" && m.brandProfileId === brandId);
  const invites = invitesQ.data ?? [];
  const left = clientSeatsLeft(clients.length, invites.length);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: membersKey });
    void qc.invalidateQueries({ queryKey: invitesKey(brandId) });
    void qc.invalidateQueries({ queryKey: ["brand-connection", brandId] });
    void qc.invalidateQueries({ queryKey: brandOverviewKey });
  };
  const onError = (e: Error) => setError(e.message);

  const manager = useMutation({ mutationFn: (m: string) => assignManager(brandId, m), onSuccess: () => { setError(null); toast("담당 직원을 바꿨어요"); refresh(); }, onError });
  const invite = useMutation({ mutationFn: () => sendInvite(brandId, email), onSuccess: () => { setError(null); setEmail(""); toast("초대 메일을 보냈어요"); refresh(); }, onError });
  const cancel = useMutation({ mutationFn: cancelInvite, onSuccess: () => { toast("초대를 취소했어요"); refresh(); }, onError });
  const remove = useMutation({ mutationFn: removeMember, onSuccess: () => { toast("고객을 내보냈어요"); refresh(); }, onError });

  return (
    <div className="flex flex-col gap-4">
      <div className={card}>
        <h2 className="m-0 font-bold text-[16px] text-[var(--w-fg-strong)]">담당 직원</h2>
        {isLead ? (
          <Select
            aria-label="담당 직원"
            value={connQ.data?.managerEmail ?? ""}
            disabled={manager.isPending}
            onChange={(v) => manager.mutate(v)}
            placeholder="담당 직원을 골라 주세요"
            options={staff.map((m) => ({ value: m.email, label: `${m.email} (${m.role})` }))}
          />
        ) : (
          <>
            <p className="m-0 text-[14px] font-semibold">{personName(connQ.data?.managerEmail)}</p>
            <p className="m-0 text-[12px] text-[var(--w-fg-neutral)]">담당 직원은 팀장만 바꿀 수 있어요.</p>
          </>
        )}
      </div>

      <div className={card}>
        <h2 className="m-0 font-bold text-[16px] text-[var(--w-fg-strong)]">고객 계정 ({clients.length + invites.length}/{MAX_CLIENTS})</h2>
        <ul className="m-0 p-0 list-none flex flex-col gap-2">
          {clients.map((c) => (
            <li key={c.email} className="flex items-center justify-between gap-2 text-[13px]">
              <span className="font-semibold">{c.email}</span>
              {isLead && <Button variant="ghost" size="sm" type="button" disabled={remove.isPending} onClick={() => remove.mutate(c.email)}>내보내기</Button>}
            </li>
          ))}
          {invites.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-2 text-[13px]">
              <span><span className="font-semibold">{i.email}</span> <span className="text-[var(--w-fg-neutral)]">초대 중 · {new Date(i.expiresAt).toLocaleDateString("ko-KR")}까지</span></span>
              <Button variant="ghost" size="sm" type="button" disabled={cancel.isPending} onClick={() => cancel.mutate(i.id)}>취소</Button>
            </li>
          ))}
          {clients.length + invites.length === 0 && <li className="text-[13px] text-[var(--w-fg-neutral)]">아직 초대한 고객이 없어요.</li>}
        </ul>

        <div className="flex flex-col gap-2 pt-3 border-t border-[var(--w-line-normal)]">
          <label htmlFor="invite-email" className="font-semibold text-[13px] text-[var(--w-fg-strong)]">고객 초대하기</label>
          <div className="flex gap-2">
            <input id="invite-email" type="email" className={input} placeholder="고객 이메일" value={email} onChange={(e) => setEmail(e.target.value)} disabled={left === 0} />
            <Button variant="primary" type="button" disabled={!email || left === 0 || invite.isPending} onClick={() => invite.mutate()}>{invite.isPending ? "보내는 중…" : "초대하기"}</Button>
          </div>
          {left === 0 && <p className="m-0 text-[12px] text-[var(--w-fg-neutral)]">고객사마다 3명까지 등록할 수 있어요. 한 명을 내보내거나 초대를 취소한 뒤 초대해 주세요.</p>}
          {error && <p role="alert" className="m-0 text-[13px] text-[var(--w-status-negative)]">{error}</p>}
          <p className="m-0 text-[12px] text-[var(--w-fg-neutral)]">초대 링크는 7일 동안 한 번만 쓸 수 있어요. 직원 초대는 설정의 구성원에서 해요.</p>
        </div>
      </div>
    </div>
  );
}
