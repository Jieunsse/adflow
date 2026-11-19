"use client";

// 브랜드 상세 › 연결 탭과 광고 계정 고르기 (기능 10-2, 10-3).
// 목록(공유받은 계정)과 번호 직접 입력을 함께 둔다 — 목록을 못 읽어도 대행을 시작할 수 있게.

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@shared/ui/Button";
import { useToast } from "@shared/ui/Toast";
import { cn } from "@shared/lib/cn";
import { fetchPickerList, workspaceKeys, type PickerItem } from "@entities/workspace/api";
import { ACTIVE_BRAND_EVENT, fetchBrandConnection, saveBrandConnection } from "../model/brandConnection";
import { brandOverviewKey } from "../model/brandOverview";
import { accountOptions, normalizeAdAccountId, PARTNER_SHARE_GUIDE } from "../model/adAccountPicker";

interface Link { brandId: string; adAccountId?: string }

async function fetchLinks(): Promise<Link[]> {
  const res = await fetch("/api/brands");
  if (!res.ok) return [];
  const data = (await res.json()) as { items?: { id: string; adAccountId?: string }[] };
  return (data.items ?? []).map((i) => ({ brandId: i.id, adAccountId: i.adAccountId }));
}

const input = "w-full rounded-lg border border-[var(--w-line-normal)] bg-[var(--w-bg-elevated)] p-3 text-[14px] font-medium";

export default function BrandConnectionTab({ brandId, brandName, nameOf }: { brandId: string; brandName: string; nameOf: (id: string) => string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [picking, setPicking] = useState(false);
  const [account, setAccount] = useState<{ id: string; name: string } | null>(null);
  const [pageId, setPageId] = useState("");
  const [pixelId, setPixelId] = useState("");
  const [manual, setManual] = useState("");
  const [manualState, setManualState] = useState<{ error?: string; checking?: boolean }>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connQ = useQuery({ queryKey: ["brand-connection", brandId], queryFn: () => fetchBrandConnection(brandId) });
  const accountsQ = useQuery({ queryKey: workspaceKeys.pickerAll("account"), queryFn: () => fetchPickerList("account"), enabled: picking, retry: false });
  const linksQ = useQuery({ queryKey: ["brand-links"], queryFn: fetchLinks, enabled: picking });
  const pagesQ = useQuery({ queryKey: workspaceKeys.pickerAll("page"), queryFn: () => fetchPickerList("page"), enabled: picking && !!account, retry: false });
  const pixelsQ = useQuery({ queryKey: workspaceKeys.picker("pixel", account?.id), queryFn: () => fetchPickerList("pixel", account?.id), enabled: picking && !!account, retry: false });

  const conn = connQ.data;
  const options = accountOptions(accountsQ.data ?? [], linksQ.data ?? [], brandId, nameOf);
  const loadFailed = accountsQ.isError;
  const empty = accountsQ.isSuccess && options.length === 0;

  async function checkManual() {
    const id = normalizeAdAccountId(manual);
    if (!id) return setManualState({ error: "광고 계정 번호는 숫자만 넣어 주세요." });
    setManualState({ checking: true });
    const res = await fetch(`/api/brands/ad-account-check?adAccountId=${encodeURIComponent(id)}`).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { id?: string; name?: string; error?: string } | undefined;
    if (!res?.ok || !data?.id) return setManualState({ error: data?.error ?? "확인하지 못했어요. 잠시 뒤 다시 해 주세요." });
    const other = (linksQ.data ?? []).find((l) => l.adAccountId === data.id && l.brandId !== brandId);
    if (other) return setManualState({ error: `이 광고 계정은 이미 '${nameOf(other.brandId)}' 브랜드에 연결돼 있어요.` });
    setManualState({});
    setAccount({ id: data.id, name: data.name ?? data.id });
  }

  async function save() {
    const page = (pagesQ.data ?? []).find((p) => p.id === pageId);
    if (!account || !page) return;
    setSaving(true);
    const pixel = (pixelsQ.data ?? []).find((p) => p.id === pixelId);
    const err = await saveBrandConnection(brandId, {
      adAccountId: account.id, adAccountName: account.name,
      pageId: page.id, pageName: page.name,
      pixelId: pixel?.id, pixelName: pixel?.name,
      igUserId: page.igUserId ?? undefined, igUsername: page.igUsername ?? undefined,
    });
    setSaving(false);
    if (err) return setError(err);
    setError(null);
    setPicking(false);
    setAccount(null);
    toast("광고 계정을 연결했어요");
    void qc.invalidateQueries({ queryKey: ["brand-connection", brandId] });
    void qc.invalidateQueries({ queryKey: brandOverviewKey });
    void qc.invalidateQueries({ queryKey: ["brand-links"] });
    window.dispatchEvent(new Event(ACTIVE_BRAND_EVENT));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl border border-[var(--w-line-normal)] bg-[var(--w-bg-elevated)] p-5 flex flex-col gap-2">
        <h2 className="m-0 font-bold text-[16px] text-[var(--w-fg-strong)]">{brandName}의 광고 계정</h2>
        {connQ.isLoading ? (
          <p className="m-0 text-[13px] text-[var(--w-fg-neutral)]">불러오는 중…</p>
        ) : conn?.adAccountId ? (
          <dl className="m-0 grid grid-cols-[80px_1fr] gap-y-1 text-[13px]">
            <dt className="text-[var(--w-fg-neutral)]">광고 계정</dt><dd className="m-0 font-semibold">{conn.adAccountName ?? conn.adAccountId}</dd>
            <dt className="text-[var(--w-fg-neutral)]">페이지</dt><dd className="m-0 font-semibold">{conn.pageName ?? "—"}</dd>
            <dt className="text-[var(--w-fg-neutral)]">픽셀</dt><dd className="m-0 font-semibold">{conn.pixelName ?? "—"}</dd>
          </dl>
        ) : (
          <p className="m-0 text-[13px] text-[var(--w-fg-neutral)]">아직 광고 계정이 연결되지 않았어요. 담당 직원이나 팀장이 아래에서 골라 주세요.</p>
        )}
        {!picking && (
          <div><Button variant="secondary" size="sm" type="button" onClick={() => setPicking(true)}>{conn?.adAccountId ? "다른 계정 고르기" : "계정 고르기"}</Button></div>
        )}
      </div>

      {picking && (
        <div className="rounded-xl border border-[var(--w-line-normal)] bg-[var(--w-bg-elevated)] p-5 flex flex-col gap-4">
          <h3 className="m-0 font-bold text-[15px] text-[var(--w-fg-strong)]">파트너 공유 받은 계정에서 고르기</h3>

          {accountsQ.isLoading && <p className="m-0 text-[13px] text-[var(--w-fg-neutral)]">공유받은 계정을 불러오는 중이에요…</p>}
          {loadFailed && <p role="alert" className="m-0 text-[13px] text-[var(--w-status-negative)]">공유받은 계정 목록을 불러오지 못했어요. 광고 계정 번호를 직접 넣어 주세요.</p>}
          {empty && (
            <div className="flex flex-col gap-2 text-[13px] text-[var(--w-fg-neutral)]">
              <p className="m-0">아직 공유받은 광고 계정이 없어요. 고객에게 파트너 공유를 요청해 주세요.</p>
              <div><Button variant="secondary" size="sm" type="button" onClick={() => { void navigator.clipboard?.writeText(PARTNER_SHARE_GUIDE); toast("안내 문구를 복사했어요"); }}>고객에게 보낼 안내 복사</Button></div>
            </div>
          )}
          {options.length > 0 && (
            <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
              {options.map((o) => (
                <li key={o.id}>
                  <button type="button" disabled={!!o.linkedTo} onClick={() => setAccount({ id: o.id, name: o.name })}
                    className={cn("w-full text-left rounded-lg border px-3 py-2.5 text-[13px] font-semibold",
                      account?.id === o.id ? "border-[var(--w-primary-normal)] bg-[var(--w-primary-soft)]" : "border-[var(--w-line-normal)]",
                      o.linkedTo ? "opacity-50 cursor-not-allowed" : "cursor-pointer")}>
                    {o.name} <span className="font-medium text-[var(--w-fg-neutral)]">{o.id}</span>
                    {o.linkedTo && <span className="block font-medium text-[12px] text-[var(--w-fg-neutral)]">&lsquo;{o.linkedTo}&rsquo; 브랜드에 이미 연결돼 있어요</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-col gap-2 pt-3 border-t border-[var(--w-line-normal)]">
            <label htmlFor="manual-account" className="font-semibold text-[13px] text-[var(--w-fg-strong)]">광고 계정 번호로 직접 넣기</label>
            <div className="flex gap-2">
              <input id="manual-account" className={input} placeholder="예: 1234567890" value={manual} onChange={(e) => setManual(e.target.value)} />
              <Button variant="secondary" type="button" onClick={checkManual} disabled={!manual || manualState.checking}>{manualState.checking ? "확인 중…" : "확인하기"}</Button>
            </div>
            {manualState.error && <p role="alert" className="m-0 text-[13px] text-[var(--w-status-negative)]">{manualState.error}</p>}
          </div>

          {account && (
            <div className="flex flex-col gap-3 pt-3 border-t border-[var(--w-line-normal)]">
              <p className="m-0 text-[13px] font-semibold">고른 계정: {account.name} <span className="font-medium text-[var(--w-fg-neutral)]">{account.id}</span></p>
              <label className="flex flex-col gap-1 text-[13px] font-semibold">페이지
                <select className={input} value={pageId} onChange={(e) => setPageId(e.target.value)}>
                  <option value="">페이지를 골라 주세요</option>
                  {(pagesQ.data ?? []).map((p: PickerItem) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[13px] font-semibold">픽셀 (선택)
                <select className={input} value={pixelId} onChange={(e) => setPixelId(e.target.value)}>
                  <option value="">나중에 고르기</option>
                  {(pixelsQ.data ?? []).map((p: PickerItem) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              {error && <p role="alert" className="m-0 text-[13px] text-[var(--w-status-negative)]">{error}</p>}
              <div className="flex gap-2">
                <Button variant="primary" type="button" onClick={save} disabled={!pageId || saving}>{saving ? "저장 중…" : "연결하기"}</Button>
                <Button variant="ghost" type="button" onClick={() => { setPicking(false); setAccount(null); }}>취소</Button>
              </div>
            </div>
          )}
          {!account && <div><Button variant="ghost" size="sm" type="button" onClick={() => setPicking(false)}>닫기</Button></div>}
        </div>
      )}
    </div>
  );
}
