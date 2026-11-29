export type LoginMethodKey = "email" | "kakao" | "google" | "facebook";
export type LoginMethodState = Record<LoginMethodKey, boolean>;

export const LOGIN_METHODS: { key: LoginMethodKey; label: string }[] = [
  { key: "email", label: "이메일" },
  { key: "kakao", label: "카카오" },
  { key: "google", label: "구글" },
  { key: "facebook", label: "페이스북" },
];

/** 연결된 방법이 둘 이상이어야 끊을 수 있다. 마지막 하나는 끊을 수 없다 (정책서 3.1). */
export function canDisconnect(state: LoginMethodState): boolean {
  return Object.values(state).filter(Boolean).length > 1;
}
