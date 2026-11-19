"use client";

// 고객사 관리 (기능명세 14-1). 영업 단계별 칸에 고객사 카드를 보여 준다.
// 카드를 다른 칸으로 끌어 단계를 바꾸고, 표로도 볼 수 있다. 끌기를 못 쓰는 사람은 상세 화면에서 단계를 고른다.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SegControl } from "@shared/ui/SegControl";
import { Button } from "@shared/ui/Button";
import { Card } from "@shared/ui/Card";
import { Chip } from "@shared/ui/Chip";
import { Skeleton } from "@shared/ui/Skeleton";
import { useToast } from "@shared/ui/Toast";
import { INQUIRY_SOURCES, STAGES, clientsApi, stageLabel, type Client, type ClientStage, type ClientView } from "@entities/client/model";

export default function ClientsPage() {
  const router = useRouter();
  const showToast = useToast();
  const { data: session } = useSession();
  const isLead = session?.role === "팀장";
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [source, setSource] = useState("meta_ad");
  const qc = useQueryClient();
  const [view, setView] = useState<"board" | "table">("board");
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<ClientStage | null>(null);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));

  const q = useQuery({
    queryKey: ["clients"],
    queryFn: () => clientsApi<{ items: ClientView[] }>("").then((d) => d.items),
    enabled: !!session && !session.browseMode,
  });
  const items = q.data ?? [];

  const move = async (id: string, stage: ClientStage) => {
    const current = items.find((v) => v.client.id === id)?.client;
    if (!current || current.stage === stage) return;
    try {
      await clientsApi<Client>(`/${id}/stage`, "POST", { stage });
      showToast(`'${current.name}'을(를) ${stageLabel(stage)}으로 옮겼어요`);
      await qc.invalidateQueries({ queryKey: ["clients"] });
    } catch (e) {
      showToast(e instanceof Error ? e.message : "단계를 바꾸지 못했어요. 잠시 뒤 다시 해 주세요.");
    }
  };

  const add = async () => {
    try {
      const c = await clientsApi<Client>("", "POST", { name: name.trim(), inquirySource: source });
      router.push(`/clients/${c.id}`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "고객사를 추가하지 못했어요.");
    }
  };

  return (
    <div className="px-12 py-9 pb-16 w-full mx-auto flex flex-col gap-6" data-screen-label="고객사 관리">
      <div className="flex justify-between items-end gap-6">
        <div>
          <h1 className="m-0 font-bold text-[28px] leading-[1.25] text-[var(--w-fg-strong)]">고객사 관리</h1>
          <p className="font-medium text-[14px] leading-[1.5] text-[var(--w-fg-neutral)] mt-1.5 mb-0">
            문의부터 재계약까지 고객사를 한곳에서 관리해요.
          </p>
        </div>
        <div className="flex gap-2 items-center">
          <SegControl
            value={view}
            onChange={setView}
            options={[{ value: "board", label: "칸 보기" }, { value: "table", label: "표 보기" }]}
          />
          <Link href="/clients/time"><Button variant="secondary" type="button">작업 시간</Button></Link>
          <Button variant="primary" type="button" onClick={() => setAdding(true)}>고객사 추가하기</Button>
        </div>
      </div>

      {adding && (
        <Card className="p-5 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 font-semibold text-[13px] text-[var(--w-fg-strong)]">
            회사 이름
            <input value={name} onChange={(e) => setName(e.target.value)} className="rounded-lg border border-[var(--w-line-normal)] p-2.5 text-[14px] font-medium" />
          </label>
          <label className="flex flex-col gap-1 font-semibold text-[13px] text-[var(--w-fg-strong)]">
            문의 경로
            <select value={source} onChange={(e) => setSource(e.target.value)} className="rounded-lg border border-[var(--w-line-normal)] p-2.5 text-[14px] font-medium">
              {INQUIRY_SOURCES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </label>
          <Button variant="secondary" type="button" onClick={() => setAdding(false)}>취소</Button>
          <Button variant="primary" type="button" disabled={!name.trim()} onClick={add}>추가하기</Button>
        </Card>
      )}

      {session?.browseMode ? (
        <Card className="py-8 px-6 font-medium text-[13px] text-[var(--w-fg-neutral)]">둘러보기에서는 고객사 기록을 저장하지 않아요.</Card>
      ) : q.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : q.isError ? (
        <Card className="py-8 px-6 font-medium text-[13px] text-[var(--w-fg-neutral)]">고객사를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</Card>
      ) : view === "table" ? (
        <Card className="p-0 overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[var(--w-line-alternative)] text-left text-[var(--w-fg-neutral)]">
                {["회사 이름", "단계", "업종", "문의 경로", "담당", "다음 할 일", "다음 할 일 날짜"].map((h) => (
                  <th key={h} className="px-4 py-2.5 font-semibold text-[12px]">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map(({ client: c, overdue }) => {
                const late = !!c.nextActionDate && c.nextActionDate < today;
                return (
                  <tr key={c.id} className="border-b border-[var(--w-line-alternative)] last:border-b-0 hover:bg-[var(--w-bg-alternative)]">
                    <td className="px-4 py-3 font-semibold">
                      <Link href={`/clients/${c.id}`} className="text-[var(--w-fg-strong)] underline-offset-2 hover:underline">{c.name}</Link>
                      {isLead && overdue && <Chip className="ml-2" variant="neg">입금 늦음</Chip>}
                    </td>
                    <td className="px-4 py-3">{stageLabel(c.stage)}</td>
                    <td className="px-4 py-3">{c.industry ?? "—"}</td>
                    <td className="px-4 py-3">{INQUIRY_SOURCES.find((s) => s.key === c.inquirySource)?.label ?? "—"}</td>
                    <td className="px-4 py-3">{c.managerEmail ?? "—"}</td>
                    <td className="px-4 py-3">{c.nextAction ?? "—"}</td>
                    <td className={`px-4 py-3 ${late ? "text-[var(--w-status-negative)]" : ""}`}>{c.nextActionDate ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      ) : (
        <div className="grid grid-cols-6 gap-3 min-w-[1100px]">
          {STAGES.map((st) => {
            const col = items.filter((v) => v.client.stage === st.key);
            return (
              <div
                key={st.key}
                className={`flex flex-col gap-2 rounded-xl p-1.5 ${overStage === st.key ? "bg-[var(--w-primary-soft)]" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setOverStage(st.key); }}
                onDragLeave={() => setOverStage((o) => (o === st.key ? null : o))}
                onDrop={(e) => {
                  e.preventDefault();
                  setOverStage(null);
                  const id = e.dataTransfer.getData("text/plain") || dragId;
                  if (id) void move(id, st.key);
                  setDragId(null);
                }}
              >
                <div className="font-bold text-[13px] text-[var(--w-fg-strong)]">{st.label} {col.length}</div>
                {col.map(({ client: c, overdue }) => {
                  const late = !!c.nextActionDate && c.nextActionDate < today;
                  return (
                    <Link
                      key={c.id}
                      href={`/clients/${c.id}`}
                      draggable
                      onDragStart={(e) => { e.dataTransfer.setData("text/plain", c.id); setDragId(c.id); }}
                      onDragEnd={() => { setDragId(null); setOverStage(null); }}
                    >
                      <Card className="p-3 flex flex-col gap-1 hover:bg-[var(--w-bg-alternative)]">
                        <span className="font-semibold text-[14px] text-[var(--w-fg-strong)]">{c.name}</span>
                        <span className="font-medium text-[12px] text-[var(--w-fg-neutral)]">
                          {[c.industry, INQUIRY_SOURCES.find((s) => s.key === c.inquirySource)?.label].filter(Boolean).join(" · ") || "업종 미입력"}
                        </span>
                        {c.nextAction && (
                          <span className={`font-medium text-[12px] ${late ? "text-[var(--w-status-negative)]" : "text-[var(--w-fg-neutral)]"}`}>
                            {c.nextAction}{c.nextActionDate ? ` · ${c.nextActionDate}` : ""}
                          </span>
                        )}
                        {/* 연체 표시는 팀장에게만 보인다 (기능명세 14-1). */}
                        {isLead && overdue && <Chip variant="neg">입금 늦음</Chip>}
                      </Card>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
