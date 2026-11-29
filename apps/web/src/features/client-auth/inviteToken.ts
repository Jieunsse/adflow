// 초대 링크로 들어온 사람이 소셜 로그인으로 다녀오는 동안 어느 초대였는지 기억한다.
// 이메일이 다른 계정으로 로그인하면 로그인 화면이 이 값으로 초대 화면에 되돌려 보낸다 (기능명세 11-0).

const KEY = "adflow:invite-token";

export function rememberInviteToken(token: string): void {
  try { sessionStorage.setItem(KEY, token); } catch {}
}

export function takeInviteToken(): string | null {
  try {
    const t = sessionStorage.getItem(KEY);
    if (t) sessionStorage.removeItem(KEY);
    return t;
  } catch {
    return null;
  }
}
