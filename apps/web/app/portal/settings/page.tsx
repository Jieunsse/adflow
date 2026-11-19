"use client";

// 고객 설정 › 로그인 방법 (기능명세 11-0-1). 같은 이메일이면 어떤 방법으로 들어와도 같은 계정이다.
// 다른 방법을 더 연결하거나 끊을 수 있고, 마지막 하나는 끊을 수 없다.

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@shared/ui/Button";
import { useToast } from "@shared/ui/Toast";
import { LOGIN_METHODS, canDisconnect, type LoginMethodState } from "./loginMethods";

async function call(method: "PUT" | "DELETE", provider: string): Promise<void> {
  const res = await fetch(method === "PUT" ? "/api/me/login-methods" : `/api/me/login-methods?provider=${provider}`, {
    method,
    ...(method === "PUT" ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ provider }) } : {}),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? "요청을 처리하지 못했어요. 잠시 뒤 다시 해 주세요.");
  }
}

export default function PortalSettingsPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({
    queryKey: ["login-methods"],
    queryFn: async () => {
      const res = await fetch("/api/me/login-methods");
      if (!res.ok) throw new Error("로그인 방법을 불러오지 못했어요.");
      return (await res.json()) as { email: string; methods: LoginMethodState };
    },
  });
  const m = useMutation({
    mutationFn: ({ method, provider }: { method: "PUT" | "DELETE"; provider: string }) => call(method, provider),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["login-methods"] }),
    onError: (e: Error) => toast(e.message),
  });
  const state = q.data?.methods;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="m-0 font-bold text-[24px] text-[var(--w-fg-strong)]">로그인 방법</h1>
        <p className="m-0 mt-1.5 font-medium text-[14px] text-[var(--w-fg-neutral)]">
          {q.data ? `${q.data.email} 계정으로 들어올 수 있는 방법이에요. ` : ""}이메일이 같으면 어떤 방법으로 들어와도 같은 계정이에요.
        </p>
      </div>
      {q.isError && <p role="alert" className="m-0 text-[13px] text-[var(--w-status-negative)]">로그인 방법을 불러오지 못했어요. 새로고침해 주세요.</p>}
      <ul className="m-0 p-0 list-none flex flex-col gap-2">
        {state && LOGIN_METHODS.map(({ key, label }) => {
          const linked = state[key];
          return (
            <li key={key} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--w-line-normal)] bg-[var(--w-bg-elevated)] px-4 py-3">
              <span className="font-semibold text-[14px] text-[var(--w-fg-strong)]">{label} <span className="font-medium text-[12px] text-[var(--w-fg-neutral)]">{linked ? "연결됨" : "연결 안 됨"}</span></span>
              {linked ? (
                <Button variant="secondary" size="sm" type="button" disabled={!canDisconnect(state) || m.isPending} title={canDisconnect(state) ? undefined : "마지막 로그인 방법은 끊을 수 없어요"} onClick={() => m.mutate({ method: "DELETE", provider: key })}>끊기</Button>
              ) : key === "email" ? (
                <Link href="/signup" className="font-semibold text-[13px] underline">가입하기</Link>
              ) : (
                <Button variant="secondary" size="sm" type="button" disabled={m.isPending} onClick={() => m.mutate({ method: "PUT", provider: key })}>연결하기</Button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
