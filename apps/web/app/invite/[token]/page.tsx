"use client";

// 고객 초대 수락과 로그인 (기능명세 11-0). 링크는 7일 동안 한 번만 쓴다.

import { use, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { Button } from "@shared/ui/Button";
import { AuthCard, Field, INPUT, Notice, postAuth } from "@features/client-auth/ui";
import { rememberInviteToken } from "@features/client-auth/inviteToken";

type Info = {
  status: "ok" | "expired" | "used" | "unknown";
  brandName: string | null;
  inviterEmail: string | null;
  email: string | null;
  maskedEmail: string | null;
};

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const mismatch = useSearchParams().get("error") === "mismatch";
  const [info, setInfo] = useState<Info | null>(null);
  const [failed, setFailed] = useState(false);
  const [social, setSocial] = useState({ kakao: false, google: false, facebook: false });
  const [form, setForm] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [over14, setOver14] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    fetch("/api/client-auth/invite-info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) })
      .then((r) => (r.ok ? (r.json() as Promise<Info>) : Promise.reject()))
      .then(setInfo)
      .catch(() => setFailed(true));
    fetch("/api/auth/providers", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : {}))
      .then((p: Record<string, unknown>) => setSocial({ kakao: !!p.kakao, google: !!p.google, facebook: !!p["facebook-client"] }))
      .catch(() => {});
  }, [token]);

  if (failed) return <AuthCard title="초대를 불러오지 못했어요" desc="잠시 뒤 링크를 다시 열어 주세요. 계속 안 되면 담당자에게 초대를 다시 요청해 주세요." />;
  if (!info) return <AuthCard title="초대를 확인하고 있어요" />;
  if (info.status === "expired") return <AuthCard title="초대 링크가 만료됐어요" desc="담당자에게 다시 요청해 주세요." />;
  if (info.status === "used") return <AuthCard title="이미 쓴 초대 링크예요" desc="이미 초대를 받아들였다면 로그인해 주세요. 아니라면 담당자에게 초대를 다시 요청해 주세요."><Link href="/login" className="underline font-semibold text-[14px]">로그인하기</Link></AuthCard>;
  if (info.status !== "ok" || !info.email) return <AuthCard title="찾을 수 없는 초대예요" desc="링크가 맞는지 확인해 주세요. 담당자에게 초대를 다시 요청할 수도 있어요." />;

  const email = info.email;
  const pwMismatch = confirm.length > 0 && confirm !== password;
  const go = (provider: "kakao" | "google" | "facebook-client") => {
    rememberInviteToken(token);
    void signIn(provider, { callbackUrl: "/portal" });
  };
  const submit = async () => {
    setBusy(true);
    setError(null);
    const f = await postAuth("signup", { email, password, agreeTerms: terms, agreePrivacy: privacy, over14, marketing });
    setBusy(false);
    if (f) setError(f);
    else setSent(true);
  };

  if (sent) return <AuthCard title="메일을 확인해 주세요" desc={`${email}로 인증 메일을 보냈어요. 메일의 링크를 누르면 가입이 끝나요. 링크는 24시간 동안 쓸 수 있어요.`} />;

  return (
    <AuthCard title={`${info.brandName} 브랜드의 광고 결과를 함께 보도록 초대받았어요`} desc={`초대한 담당자: ${info.inviterEmail?.split("@")[0] ?? "담당자"}. 로그인 방법을 골라 주세요.`}>
      {mismatch && (
        <Notice tone="error">초대받은 이메일({info.maskedEmail})과 다른 계정이에요. 초대받은 이메일로 로그인하거나, 담당자에게 초대를 다시 요청해 주세요.</Notice>
      )}
      <div className="flex flex-col gap-2.5">
        {social.kakao && <Button variant="secondary" size="lg" block type="button" onClick={() => go("kakao")}>카카오로 계속하기</Button>}
        {social.google && <Button variant="secondary" size="lg" block type="button" onClick={() => go("google")}>구글로 계속하기</Button>}
        {social.facebook && <Button variant="secondary" size="lg" block type="button" onClick={() => go("facebook-client")}>페이스북으로 계속하기</Button>}
        {!form && <Button variant="primary" size="lg" block type="button" onClick={() => setForm(true)}>이메일로 가입하기</Button>}
      </div>
      {form && (
        <div className="flex flex-col gap-4">
          {error && <Notice tone="error">{error}</Notice>}
          <Field id="email" label="이메일 (초대받은 이메일이라 바꿀 수 없어요)">
            <input id="email" type="email" value={email} readOnly className={INPUT} />
          </Field>
          <Field id="password" label="비밀번호 (8자 이상, 영문과 숫자)">
            <input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={INPUT} />
          </Field>
          <Field id="confirm" label="비밀번호 확인">
            <input id="confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={INPUT} aria-invalid={pwMismatch} />
          </Field>
          {pwMismatch && <span className="font-medium text-[12px] text-[var(--w-status-negative)]">비밀번호가 서로 달라요.</span>}
          <div className="flex flex-col gap-2 font-medium text-[13px] text-[var(--w-fg-strong)]">
            <label className="flex items-center gap-2"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} /> <span><Link href="/terms" className="underline">이용약관</Link>에 동의해요 (필수)</span></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} /> <span><Link href="/privacy" className="underline">개인정보처리방침</Link>에 동의해요 (필수)</span></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={over14} onChange={(e) => setOver14(e.target.checked)} /> 만 14세 이상이에요 (필수)</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} /> 마케팅 정보를 받을게요 (선택)</label>
          </div>
          <Button variant="primary" size="lg" block type="button" disabled={busy || !password || !confirm || pwMismatch || !terms || !privacy || !over14} onClick={submit}>
            {busy ? "보내는 중…" : "가입하기"}
          </Button>
        </div>
      )}
      <p className="m-0 text-center font-medium text-[13px] text-[var(--w-fg-neutral)]">이미 가입했나요? <Link href="/login" className="underline">로그인하기</Link></p>
    </AuthCard>
  );
}
