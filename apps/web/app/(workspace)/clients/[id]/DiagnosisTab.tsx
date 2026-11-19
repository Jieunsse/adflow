"use client";

// 고객사 진단 탭 (기능명세 14-2·9). 계약 전 고객사의 광고 계정에서 지난 광고를 가져와 보고, 직원이 쓴 진단서 파일을 올린다.
// 계약하지 않으면 가져온 광고 데이터는 30일 뒤 지운다. 진단서는 직원이 이 화면을 보고 직접 쓴다 (1차).

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@shared/ui/Button";
import { Card } from "@shared/ui/Card";
import { useToast } from "@shared/ui/Toast";
import { historyJson, historyRefetchInterval, type HistoryView } from "@entities/history/model";
import { PastAdsPanel } from "@entities/history/ui/PastAdsPanel";

interface DiagnosisFile {
  id: string;
  name: string;
  size: number;
  uploadedBy: string;
  uploadedAt: string;
}

interface Diagnosis {
  history: HistoryView;
  files: DiagnosisFile[];
}

const INPUT = "rounded-lg border border-[var(--w-line-normal)] p-2.5 text-[14px] font-medium text-[var(--w-fg-strong)] bg-[var(--w-bg-elevated)]";
const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);

export function DiagnosisTab({ clientId }: { clientId: string }) {
  const qc = useQueryClient();
  const showToast = useToast();
  const [account, setAccount] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const key = ["client-diagnosis", clientId];

  const q = useQuery({
    queryKey: key,
    queryFn: () => historyJson<Diagnosis>(`/api/clients/${clientId}/diagnosis`),
    refetchInterval: (query) => historyRefetchInterval(query.state.data?.history),
  });

  const start = useMutation({
    mutationFn: (adAccountId: string) => historyJson(`/api/clients/${clientId}/diagnosis/import`, "POST", { adAccountId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
    onError: (e) => showToast(e instanceof Error ? e.message : "가져오지 못했어요."),
  });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const res = await fetch(`/api/diagnosis/${clientId}/files?name=${encodeURIComponent(file.name)}`, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: file,
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "파일을 올리지 못했어요. 잠시 뒤 다시 해 주세요.");
      }
    },
    onSuccess: async () => {
      showToast("진단서를 올렸어요");
      await qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : "파일을 올리지 못했어요."),
  });

  const last = q.data?.history.lastImport;
  const files = q.data?.files ?? [];

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-5 flex flex-col gap-3">
        <h2 className="m-0 font-bold text-[15px] text-[var(--w-fg-strong)]">진단용으로 가져오기</h2>
        <p className="m-0 font-medium text-[13px] text-[var(--w-fg-neutral)]">
          고객사 광고 계정의 최근 12개월 광고를 가져와요. 계약하지 않으면 가져온 데이터는 30일 뒤 지워져요.
        </p>
        {!last && (
          <div className="flex gap-2">
            <label htmlFor="diag-account" className="sr-only">광고 계정 번호</label>
            <input id="diag-account" placeholder="광고 계정 번호 (예: act_1234567890)" value={account} onChange={(e) => setAccount(e.target.value)} className={INPUT + " flex-1"} />
          </div>
        )}
      </Card>

      <PastAdsPanel
        history={q.data?.history}
        isLoading={q.isLoading}
        importing={start.isPending}
        importLabel="진단용으로 다시 가져오기"
        openExperiment={false}
        onImport={() => start.mutate(last?.adAccountId ?? account)}
      />

      <Card className="p-5 flex flex-col gap-3">
        <h2 className="m-0 font-bold text-[15px] text-[var(--w-fg-strong)]">진단서 파일</h2>
        {files.length === 0 && <span className="font-medium text-[13px] text-[var(--w-fg-neutral)]">아직 올린 진단서가 없어요.</span>}
        {files.map((f) => (
          <div key={f.id} className="flex items-center gap-3 font-medium text-[13px] border-b border-[var(--w-line-normal)] pb-2">
            <a href={`/api/diagnosis/${clientId}/files/${f.id}`} className="underline text-[var(--w-fg-strong)] break-all">{f.name}</a>
            <span className="text-[var(--w-fg-neutral)]">{kb(f.size)} · {f.uploadedBy} · {new Date(f.uploadedAt).toLocaleDateString("ko-KR")}</span>
          </div>
        ))}
        <input
          ref={fileInput}
          type="file"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload.mutate(f);
            e.target.value = "";
          }}
        />
        <div className="flex justify-end">
          <Button variant="primary" type="button" disabled={upload.isPending} onClick={() => fileInput.current?.click()}>
            진단서 올리기
          </Button>
        </div>
      </Card>
    </div>
  );
}
