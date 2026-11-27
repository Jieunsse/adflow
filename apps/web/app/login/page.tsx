"use client";

import { Suspense, useEffect, useState } from "react";
import { signIn, useSession } from "next-auth/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Icon from "@shared/ui/Icon";
import { Button } from "@shared/ui/Button";
import { takeInviteToken } from "@features/client-auth/inviteToken";

const MAINTENANCE = process.env.NEXT_PUBLIC_MAINTENANCE_MODE === "true";

const ERROR_MESSAGES: Record<string, string> = {
  OAuthSignin: "Meta 앱 연결 중 오류가 발생했어요. Meta 개발자 계정이 일시 정지됐을 수 있어요.",
  OAuthCallback: "Meta 앱 연결 중 오류가 발생했어요. Meta 개발자 계정이 일시 정지됐을 수 있어요.",
  OAuthAccountNotLinked: "이미 다른 방식으로 가입된 계정이에요.",
  AccessDenied: "앱 접근이 거부됐어요. 테스터로 등록된 계정인지 확인해주세요.",
  NotClient: "고객으로 등록되지 않은 이메일이에요. 담당자에게 이 이메일을 등록해 달라고 요청해 주세요.",
  EmailNotVerified: "이메일이 확인되지 않은 계정이에요. 이메일 인증을 마친 계정으로 로그인해 주세요.",
  Default: "로그인 중 문제가 발생했어요. 잠시 후 다시 시도해주세요.",
};

function LoginContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const errorCode = searchParams.get("error");
  const errorMessage = errorCode ? (ERROR_MESSAGES[errorCode] ?? ERROR_MESSAGES.Default) : null;
  const [loading, setLoading] = useState(false);
  const { status: sessionStatus } = useSession();
  const [facebookAvailable, setFacebookAvailable] = useState<boolean | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [clientEmail, setClientEmail] = useState("");
  const [clientPassword, setClientPassword] = useState("");
  const [clientError, setClientError] = useState<string | null>(null);
  const [social, setSocial] = useState<{ google: boolean; kakao: boolean; facebook: boolean }>({ google: false, kakao: false, facebook: false });

  async function handleClientLogin() {
    setLoading(true);
    setClientError(null);
    const r = await signIn("client-email", { email: clientEmail, password: clientPassword, redirect: false });
    if (r?.ok && !r.error) {
      router.replace("/portal");
      return;
    }
    setLoading(false);
    setClientError(r?.error && r.error !== "CredentialsSignin" ? r.error : "이메일이나 비밀번호가 맞지 않아요. 다시 확인해 주세요.");
  }

  // 초대 링크에서 소셜 로그인했는데 초대받은 이메일이 아니면 초대 화면에서 안내한다 (기능명세 11-0).
  useEffect(() => {
    if (errorCode !== "NotClient" && errorCode !== "EmailNotVerified") return;
    const token = takeInviteToken();
    if (token) router.replace(`/invite/${encodeURIComponent(token)}?error=mismatch`);
  }, [errorCode, router]);

  useEffect(() => {
    const prev = document.documentElement.getAttribute("data-theme");
    document.documentElement.setAttribute("data-theme", "light");
    return () => {
      if (prev) document.documentElement.setAttribute("data-theme", prev);
    };
  }, []);

  useEffect(() => {
    fetch("/api/auth/providers", { cache: "no-store" })
      .then((res) => res.ok ? res.json() : {})
      .then((providers: Record<string, unknown>) => {
        setFacebookAvailable(!!providers.facebook);
        // 카카오·구글은 키를 넣었을 때만 켜진다. 켜진 것만 버튼을 보여 준다.
        setSocial({ google: !!providers.google, kakao: !!providers.kakao, facebook: !!providers["facebook-client"] });
      })
      .catch(() => setFacebookAvailable(false));
  }, []);

  async function handleLogin() {
    if (facebookAvailable !== true) return;
    setLoading(true);
    setLoginError(null);
    try {
      const result = await signIn("facebook", { callbackUrl: "/dashboard", redirect: false });
      if (result?.error) setLoginError(ERROR_MESSAGES[result.error] ?? ERROR_MESSAGES.Default);
      else if (result?.url) window.location.assign(result.url);
      else setLoginError(ERROR_MESSAGES.Default);
    } catch {
      setLoginError(ERROR_MESSAGES.Default);
    } finally {
      setLoading(false);
    }
  }

  async function handleBrowse() {
    setLoading(true);
    setLoginError(null);
    try {
      await signIn("guest", { callbackUrl: "/dashboard" });
    } catch {
      setLoginError(ERROR_MESSAGES.Default);
    } finally {
      setLoading(false);
    }
  }

  const visibleError = loginError ?? errorMessage;

  return (
    <div
      className="adflow [font-family:var(--w-font-sans)] [color:var(--w-fg-normal)] [background:var(--w-bg-alternative)] text-[14px] min-h-screen [color-scheme:light] [-webkit-font-smoothing:antialiased] [text-rendering:optimizeLegibility]"
      style={{ colorScheme: "light" }}
    >
      <div
        className="min-h-screen grid [grid-template-columns:1.05fr_1fr] [background:var(--w-bg-elevated)]"
        data-screen-label="로그인"
      >
        <aside className="[background:var(--w-surface-narrative)] px-16 py-14 text-[var(--w-on-narrative)] flex flex-col justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[var(--w-primary-normal)] grid place-items-center text-white font-extrabold text-base leading-none">A</div>
            <span className="[font-family:var(--w-font-display)] font-extrabold text-lg leading-none">AdFlow</span>
          </div>

          <div className="flex flex-col gap-4 max-w-[420px]">
            <p className="m-0 font-semibold text-sm text-[var(--w-on-narrative-neutral)]">매주 실험하고, 결과를 기록으로 남기는 광고 대행</p>
            <p className="m-0 [font-family:var(--w-font-display)] font-bold text-[36px] leading-[1.3] tracking-[-0.02em]">
              광고비를 쓸수록,<br />브랜드의 노하우가 쌓입니다
            </p>
          </div>

          <div />
        </aside>

        <section className="px-20 py-16 flex flex-col justify-center gap-7">
          <div style={{ maxWidth: 380, width: "100%" }}>
            <h1 style={{ font: "800 32px/1.25 var(--w-font-display)", color: "var(--w-fg-strong)", letterSpacing: "-0.024em", margin: "0 0 10px" }}>
              로그인
            </h1>
            <p style={{ font: "500 14px/1.6 var(--w-font-sans)", color: "var(--w-fg-neutral)", margin: "0 0 28px" }}>
              팀원은 Facebook으로, 고객사 담당자는 이메일로 로그인해요.
            </p>

            {visibleError && (
              <div className="flex items-start gap-2.5 px-[14px] py-3 rounded-[10px] border bg-[var(--w-bg-elevated)] border-[var(--w-line-normal)] text-[var(--w-fg-normal)]" style={{ marginBottom: 16 }}>
                <Icon name="warn" size={16} className="shrink-0 text-[var(--w-status-negative)]" />
                <div>
                  <div style={{ font: "700 13px/1.4 var(--w-font-sans)" }}>로그인할 수 없어요</div>
                  <div style={{ font: "500 12.5px/1.5 var(--w-font-sans)", marginTop: 2 }}>{visibleError}</div>
                  {errorCode && <div style={{ font: "500 11.5px/1.5 var(--w-font-sans)", marginTop: 4, opacity: 0.6 }}>에러 코드: {errorCode}</div>}
                </div>
              </div>
            )}

            {MAINTENANCE ? (
              <div className="flex items-start gap-2.5 px-[14px] py-3 rounded-[10px] border bg-[var(--w-bg-elevated)] border-[var(--w-line-normal)] text-[var(--w-fg-normal)]">
                <Icon name="warn" size={16} className="shrink-0 text-[var(--w-status-cautionary)]" />
                <div>
                  <div style={{ font: "700 13px/1.4 var(--w-font-sans)" }}>현재 서비스 점검 중</div>
                  <div style={{ font: "500 12.5px/1.5 var(--w-font-sans)", marginTop: 2 }}>Meta 연동 관련 작업이 진행 중이에요. 완료 후 다시 로그인할 수 있어요.</div>
                </div>
              </div>
            ) : (
              <>
                {facebookAvailable === false ? (
                  <div className="flex items-start gap-2.5 px-[14px] py-3 rounded-[10px] border border-[var(--w-line-normal)] bg-[var(--w-bg-elevated)] text-[var(--w-fg-neutral)]">
                    <Icon name="info" size={16} />
                    <div style={{ font: "500 12.5px/1.5 var(--w-font-sans)" }}>현재 Facebook 로그인을 사용할 수 없어요. 관리자에게 Meta 앱 설정을 확인해주세요.</div>
                  </div>
                ) : (
                  <Button variant="primary" size="lg" block type="button" onClick={handleLogin} disabled={loading || facebookAvailable !== true}>
                    {loading ? <Icon name="spinner" size={16} /> : <Icon name="facebook" size={16} />}
                    {facebookAvailable === null ? "Facebook 로그인 확인 중…" : loading ? "Facebook에 연결 중…" : "Facebook으로 로그인"}
                  </Button>
                )}
                <Button variant="secondary" size="lg" block type="button" onClick={handleBrowse} disabled={loading || sessionStatus === "loading"} style={{ marginTop: 10 }}>
                  로그인 없이 서비스 둘러보기
                </Button>
                <p style={{ font: "500 12px/1.6 var(--w-font-sans)", color: "var(--w-fg-neutral)", margin: "16px 0 0", textAlign: "center" }}>
                  광고 계정 관리 · 페이지 정보 · 광고 게재 권한을 사용해요.<br />
                  필요한 권한 외에는 요청하지 않아요.
                </p>

                {/* 고객 로그인 (정책서 3.1) — 대행 고객사 담당자. 직원은 위 Facebook 로그인을 쓴다. */}
                <div className="mt-8 pt-6 border-t border-[var(--w-line-normal)] flex flex-col gap-3">
                  <h2 className="m-0 font-bold text-[15px] text-[var(--w-fg-strong)]">고객사 담당자이신가요?</h2>
                  {clientError && (
                    <div role="alert" className="rounded-lg px-3.5 py-3 font-medium text-[13px] bg-[var(--w-status-negative-soft)] text-[var(--w-status-negative)]">{clientError}</div>
                  )}
                  <label htmlFor="client-email" className="sr-only">이메일</label>
                  <input id="client-email" type="email" autoComplete="email" placeholder="이메일" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} className="w-full rounded-lg border border-[var(--w-line-normal)] p-3 text-[14px] font-medium" />
                  <label htmlFor="client-password" className="sr-only">비밀번호</label>
                  <input id="client-password" type="password" autoComplete="current-password" placeholder="비밀번호" value={clientPassword} onChange={(e) => setClientPassword(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void handleClientLogin(); }} className="w-full rounded-lg border border-[var(--w-line-normal)] p-3 text-[14px] font-medium" />
                  <Button variant="primary" size="lg" block type="button" onClick={handleClientLogin} disabled={loading || !clientEmail || !clientPassword}>
                    이메일로 로그인
                  </Button>
                  {social.kakao && (
                    <Button variant="secondary" size="lg" block type="button" disabled={loading} onClick={() => signIn("kakao", { callbackUrl: "/portal" })}>카카오로 계속하기</Button>
                  )}
                  {social.facebook && (
                    <Button variant="secondary" size="lg" block type="button" disabled={loading} onClick={() => signIn("facebook-client", { callbackUrl: "/portal" })}>페이스북으로 계속하기</Button>
                  )}
                  {social.google && (
                    <Button variant="secondary" size="lg" block type="button" disabled={loading} onClick={() => signIn("google", { callbackUrl: "/portal" })}>구글로 계속하기</Button>
                  )}
                  <div className="flex justify-between font-medium text-[13px] text-[var(--w-fg-neutral)]">
                    <Link href="/signup" className="underline">회원가입하기</Link>
                    <Link href="/reset-password" className="underline">비밀번호를 잊었어요</Link>
                  </div>
                </div>
              </>
            )}

            <div style={{ display: "flex", gap: 14, marginTop: 32, font: "500 12px/1 var(--w-font-sans)", color: "var(--w-fg-neutral)" }}>
              <span>© 2026 AdFlow</span>
              <span>·</span>
              <Link href="/terms" style={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: 3 }}>이용약관</Link>
              <Link href="/privacy" style={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: 3 }}>개인정보처리방침</Link>
              <span>고객지원</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginContent />
    </Suspense>
  );
}
