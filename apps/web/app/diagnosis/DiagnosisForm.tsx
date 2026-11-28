"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { Button } from "@shared/ui/Button";
import { AuthCard, Field, INPUT, Notice } from "@features/client-auth/ui";

const SPEND = [
  { value: "under100", label: "100만 원 미만" },
  { value: "100to300", label: "100~300만 원" },
  { value: "300to1000", label: "300~1,000만 원" },
  { value: "over1000", label: "1,000만 원 이상" },
] as const;

type Utm = { utmSource?: string; utmMedium?: string; utmCampaign?: string };

export function DiagnosisForm({ utm }: { utm: Utm }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [brand, setBrand] = useState("");
  const [email, setEmail] = useState("");
  const [spend, setSpend] = useState("");
  const [ranMeta, setRanMeta] = useState<"" | "yes" | "no">("");
  const [message, setMessage] = useState("");
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const ready = name && phone && brand && email && spend && ranMeta && agree;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/diagnosis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name, phone, brand, email, monthlySpend: spend, ranMetaAds: ranMeta === "yes", message, agreePrivacy: agree, ...utm,
      }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) return setDone(true);
    const data = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
    setError(data?.error ?? "신청을 보내지 못했어요. 잠시 뒤 다시 해 주세요.");
  };

  if (done && spend === "under100") {
    return (
      <AuthCard
        title="신청을 받았어요"
        desc="지금은 월 광고비 100만 원 이상인 브랜드부터 함께하고 있어요. 혼자서도 쓸 수 있는 개인 구독을 준비하고 있으니, 나오면 이메일로 먼저 알려 드릴게요."
      />
    );
  }
  if (done) {
    return (
      <AuthCard
        title="신청을 받았어요"
        desc={`${name}님, 확인하고 ${phone}로 카카오톡 연락을 드릴게요. 진단 결과는 ${email}로 보내 드려요.`}
      />
    );
  }

  return (
    <AuthCard title="무료 진단 신청" desc="지금 하고 있는 Meta 광고를 살펴보고, 무엇부터 바꾸면 좋을지 알려 드려요.">
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        {error && <Notice tone="error">{error}</Notice>}
        <Field id="name" label="이름">
          <input id="name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />
        </Field>
        <Field id="phone" label="연락처 (휴대폰)">
          <input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="010-1234-5678" required value={phone} onChange={(e) => setPhone(e.target.value)} className={INPUT} />
        </Field>
        <Field id="brand" label="브랜드 이름">
          <input id="brand" autoComplete="organization" required value={brand} onChange={(e) => setBrand(e.target.value)} className={INPUT} />
        </Field>
        <Field id="email" label="이메일">
          <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT} />
        </Field>
        <Choices legend="월 광고비">
          {SPEND.map((o) => (
            <Choice key={o.value} name="spend" value={o.value} checked={spend === o.value} onChange={setSpend}>{o.label}</Choice>
          ))}
        </Choices>
        <Choices legend="Meta 광고를 해 본 적 있나요">
          <Choice name="ranMeta" value="yes" checked={ranMeta === "yes"} onChange={() => setRanMeta("yes")}>있어요</Choice>
          <Choice name="ranMeta" value="no" checked={ranMeta === "no"} onChange={() => setRanMeta("no")}>없어요</Choice>
        </Choices>
        <Field id="message" label="하고 싶은 말 (선택)">
          <textarea id="message" rows={4} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} className={`${INPUT} resize-y`} />
        </Field>
        <div className="flex flex-col gap-1">
          <label className="flex items-center gap-2 font-medium text-[13px] text-[var(--w-fg-strong)]">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>상담을 위한 <Link href="/privacy" target="_blank" className="underline">개인정보 수집</Link>에 동의해요 (필수)</span>
          </label>
          <span className="pl-6 font-medium text-[12px] text-[var(--w-fg-neutral)]">상담이 끝나고 1년 뒤 지워요.</span>
        </div>
        <Button variant="primary" size="lg" block type="submit" disabled={busy || !ready}>
          {busy ? "보내는 중…" : "무료 진단 신청하기"}
        </Button>
      </form>
    </AuthCard>
  );
}

function Choices({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
      <legend className="mb-1.5 p-0 font-semibold text-[13px] text-[var(--w-fg-strong)]">{legend}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function Choice({ name, value, checked, onChange, children }: {
  name: string; value: string; checked: boolean; onChange: (v: string) => void; children: ReactNode;
}) {
  return (
    <label
      className={`cursor-pointer rounded-lg border px-3 py-2 font-medium text-[13px] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--w-focus-ring)] ${
        checked
          ? "border-[var(--w-primary-normal)] bg-[var(--w-primary-soft)] text-[var(--w-fg-strong)]"
          : "border-[var(--w-line-normal)] text-[var(--w-fg-neutral)]"
      }`}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={() => onChange(value)} className="sr-only" />
      {children}
    </label>
  );
}
