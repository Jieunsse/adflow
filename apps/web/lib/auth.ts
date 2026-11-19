import type { AuthOptions } from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"
import FacebookProvider from "next-auth/providers/facebook"
import GoogleProvider from "next-auth/providers/google"
import KakaoProvider from "next-auth/providers/kakao"
import { decode } from "next-auth/jwt"
import { credentialsCache, type MetaCredentials } from "./meta-credentials"
import { exchangeForBackendToken } from "@shared/lib/backend/exchange"
import { callAccount } from "@shared/lib/backend/account"

// 고객 로그인 방법 (정책서 3.1). 직원은 Facebook 으로만 들어온다.
const CLIENT_PROVIDERS = new Set(["client-email", "google", "kakao", "facebook-client"])

type Providers = NonNullable<AuthOptions["providers"]>

const GRAPH = "https://graph.facebook.com/v20.0"
const SCOPE =
  "public_profile,email,ads_management,ads_read,pages_show_list,pages_read_engagement,business_management,instagram_basic,instagram_manage_insights"

// Exchanges the short-lived (1-2h) login token for a 60-day long-lived token.
// Falls back to the short-lived token on failure — works for now but expires soon.
async function exchangeForLongLivedToken(
  shortLivedToken: string,
  clientId: string,
  clientSecret: string,
): Promise<string> {
  try {
    const url = new URL(`${GRAPH}/oauth/access_token`)
    url.searchParams.set("grant_type", "fb_exchange_token")
    url.searchParams.set("client_id", clientId)
    url.searchParams.set("client_secret", clientSecret)
    url.searchParams.set("fb_exchange_token", shortLivedToken)
    const res = await fetch(url)
    const data = (await res.json()) as { access_token?: string }
    return res.ok ? data.access_token ?? shortLivedToken : shortLivedToken
  } catch {
    return shortLivedToken
  }
}

// 자격증명 캡처(meta) 는 callbacks.jwt 안의 token 교환에만 사용. session 검증은 자격증명 불필요.
function buildCommonOptions(meta?: MetaCredentials): AuthOptions {
  const providers: Providers = [
    CredentialsProvider({
      id: "guest",
      name: "Guest",
      credentials: {},
      async authorize() {
        return { id: "guest", name: "둘러보기 사용자", email: "guest@adflow.local" }
      },
    }),
  ]

  // 둘러보기 전용 환경(백엔드 미배포)에서는 실사용 로그인을 막는다 — 로그인에 성공해도
  // 영속 레이어가 없어 빈 화면이 된다. 게스트 provider 만 남긴다.
  const browseOnly = process.env.ADFLOW_BROWSE_ONLY === "true"

  // Meta 자격증명이 있을 때만 Facebook provider 등록. 없으면 마법사로 강제 이동 (middleware 가드).
  if (meta && !browseOnly) {
    providers.unshift(
      FacebookProvider({
        clientId: meta.clientId,
        clientSecret: meta.clientSecret,
        authorization: {
          url: "https://www.facebook.com/v20.0/dialog/oauth",
          params: { scope: SCOPE },
        },
      }),
    )
  }

  if (!browseOnly) {
    // 고객용 페이스북 로그인. 직원 로그인과 달리 광고 권한 없이 이름·이메일만 받는다 (정책서 3.1).
    // Meta 앱의 로그인 리디렉션 주소에 /api/auth/callback/facebook-client 도 넣어야 한다.
    if (meta) {
      providers.push(
        FacebookProvider({
          id: "facebook-client",
          clientId: meta.clientId,
          clientSecret: meta.clientSecret,
          authorization: { url: "https://www.facebook.com/v20.0/dialog/oauth", params: { scope: "public_profile,email" } },
        }),
      )
    }
    providers.push(
      CredentialsProvider({
        id: "client-email",
        name: "이메일",
        credentials: { email: { type: "email" }, password: { type: "password" } },
        async authorize(credentials) {
          // 잠금·인증 여부·고객 등록 확인은 서버가 한다. 실패 문구는 그대로 로그인 화면에 보인다.
          const r = await callAccount("login", { email: credentials?.email, password: credentials?.password })
          if (!r.ok) throw new Error(r.data.error ?? "로그인하지 못했어요. 잠시 뒤 다시 해 주세요.")
          const email = String(r.data.email)
          return { id: email, email, name: email }
        },
      }),
    )
    // 카카오·구글은 개발자 콘솔에 앱을 등록해 키를 넣었을 때만 켠다.
    if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
      providers.push(
        GoogleProvider({ clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET }),
      )
    }
    if (process.env.KAKAO_CLIENT_ID && process.env.KAKAO_CLIENT_SECRET) {
      providers.push(
        KakaoProvider({ clientId: process.env.KAKAO_CLIENT_ID, clientSecret: process.env.KAKAO_CLIENT_SECRET }),
      )
    }
  }

  return {
    // 명시 지정 필수 — 없으면 NextAuth가 authOptions 해시로 자체 폴백해서
    // proxy.ts(withAuth, process.env.NEXTAUTH_SECRET 직접 참조)와 세션 암호화 키가 어긋난다.
    secret: process.env.NEXTAUTH_SECRET,
    debug: false,
    logger: {
      error(code) {
        console.error("[NextAuth][error]", code)
      },
      warn(code) {
        console.warn("[NextAuth][warn]", code)
      },
    },
    providers,
    pages: {
      signIn: "/login",
    },
    callbacks: {
      // 카카오·구글·페이스북(고객)은 그 서비스가 준 이메일이고, 직원이 고객으로 초대한 이메일일 때만 들어온다.
      async signIn({ account, profile, user }) {
        if (account?.provider !== "google" && account?.provider !== "kakao" && account?.provider !== "facebook-client") return true
        const p = profile as { email_verified?: boolean; kakao_account?: { email?: string; is_email_verified?: boolean } } | undefined
        // shortcut: 페이스북은 이메일 확인 여부를 따로 주지 않는다. 이메일을 줬으면 확인된 것으로 본다. 계정 탈취 우려가 생기면 이메일 인증 메일을 한 번 더 보낸다.
        const verified =
          account.provider === "google"
            ? p?.email_verified === true
            : account.provider === "kakao"
              ? p?.kakao_account?.is_email_verified === true
              : !!user.email
        const email = user.email ?? p?.kakao_account?.email
        if (!verified || !email) return "/login?error=EmailNotVerified"
        const r = await callAccount("client-check", { email })
        return r.ok ? true : "/login?error=NotClient"
      },
      async jwt({ token, account, trigger, session }) {
        if (account?.provider === "guest") {
          token.browseMode = true
          if (!token.role) token.role = "팀장"
        }
        if (account && account.provider !== "guest") token.browseMode = false
        // 고객 로그인의 토큰은 Meta 광고 권한이 없고 쓸 곳도 없다. 직원 토큰 자리에 넣지 않는다.
        if (account?.access_token && meta && !CLIENT_PROVIDERS.has(account.provider)) {
          token.accessToken = await exchangeForLongLivedToken(
            account.access_token,
            meta.clientId,
            meta.clientSecret,
          )
        }
        // 로그인 직후 Spring 백엔드와 1회 교환. 게스트·백엔드 미설정이면 내부에서 건너뛴다.
        // 실패해도 로그인 자체는 깨지 않는다. 다만 저장 기능은 백엔드 토큰이 있어야 쓸 수 있다.
        if (account && token.email) {
          const issued = await exchangeForBackendToken({
            ownerKey: token.email,
            email: token.email,
            client: CLIENT_PROVIDERS.has(account.provider),
            provider: account.provider,
            metaConnection: {
              accessToken: token.accessToken,
              igAccessToken: token.igAccessToken,
              adAccountId: token.adAccountId,
              adAccountName: token.adAccountName,
              pageId: token.pageId,
              pageName: token.pageName,
              pixelId: token.pixelId,
              pixelName: token.pixelName,
              igUserId: token.igUserId,
              igUsername: token.igUsername,
            },
          })
          if (issued) {
            token.backendToken = issued.token
            token.backendTokenExpiresAt = issued.expiresAt
            token.backendRefreshToken = issued.refreshToken
            token.role = issued.role
          } else if (!token.role && !CLIENT_PROVIDERS.has(account.provider)) {
            // 백엔드가 없는 환경(설치 마법사·로컬)에서는 막을 서버도 없다. 예전처럼 팀장으로 둔다.
            // 고객 로그인은 여기서 팀장이 되면 안 된다 — 역할 없이 두면 화면 가드가 막는다.
            token.role = "팀장"
          }
        }
        if (trigger === "update" && session) {
          const requested = session as typeof session & { igSessionUpdate?: unknown }
          const currentToken = token as typeof token & { igSessionUpdateJti?: unknown }
          if (typeof requested.adAccountId === "string" && requested.adAccountId.length <= 200) {
            token.adAccountId = requested.adAccountId
            if (typeof requested.adAccountName === "string" && requested.adAccountName.length <= 200) token.adAccountName = requested.adAccountName
          }
          if (typeof requested.pageId === "string" && requested.pageId.length <= 200) {
            token.pageId = requested.pageId
            if (typeof requested.pageName === "string" && requested.pageName.length <= 200) token.pageName = requested.pageName
          }
          if (typeof requested.pixelId === "string" && requested.pixelId.length <= 200) {
            token.pixelId = requested.pixelId
            if (typeof requested.pixelName === "string" && requested.pixelName.length <= 200) token.pixelName = requested.pixelName
          }
          if (typeof requested.igUserId === "string" && requested.igUserId.length <= 200) {
            if (requested.igUserId !== token.igUserId) delete token.igAccessToken
            token.igUserId = requested.igUserId
            if (typeof requested.igUsername === "string" && requested.igUsername.length <= 200) token.igUsername = requested.igUsername
          }

          if (token.sub === "guest" && requested.browseMode === true) token.browseMode = true

          if (typeof requested.igSessionUpdate === "string" && process.env.NEXTAUTH_SECRET) {
            try {
              const issued = await decode({ token: requested.igSessionUpdate, secret: process.env.NEXTAUTH_SECRET }) as
                ({ purpose?: unknown; ownerKey?: unknown; igAccessToken?: unknown; igUserId?: unknown; igUsername?: unknown; exp?: unknown; jti?: unknown } | null)
              const ownerKey = token.sub ?? token.email ?? token.jti
              if (issued?.purpose === "ig-session-update" && issued.ownerKey === ownerKey &&
                typeof issued.jti === "string" && issued.jti !== currentToken.igSessionUpdateJti &&
                typeof issued.exp === "number" && issued.exp > Math.floor(Date.now() / 1000) &&
                typeof issued.igAccessToken === "string" && issued.igAccessToken.length > 0 &&
                typeof issued.igUserId === "string" && issued.igUserId.length > 0 &&
                typeof issued.igUsername === "string") {
                token.igAccessToken = issued.igAccessToken
                token.igUserId = issued.igUserId
                token.igUsername = issued.igUsername
                currentToken.igSessionUpdateJti = issued.jti
              }
            } catch {
              // Invalid client-supplied update capability is ignored.
            }
          }
        }
        return token
      },
      async session({ session, token }) {
        session.accessToken = token.accessToken as string | undefined
        session.igAccessToken = token.igAccessToken as string | undefined
        session.adAccountId = token.adAccountId as string | undefined
        session.adAccountName = token.adAccountName as string | undefined
        session.pageId = token.pageId as string | undefined
        session.pageName = token.pageName as string | undefined
        session.pixelId = token.pixelId as string | undefined
        session.pixelName = token.pixelName as string | undefined
        session.igUserId = token.igUserId as string | undefined
        session.igUsername = token.igUsername as string | undefined
        session.browseMode = token.browseMode as boolean | undefined
        session.role = token.role as "팀장" | "팀원·게재" | "팀원·검토" | "고객" | undefined
        // 둘러보기 모드: 실제 IG 연결이 없으므로 연결 탭과 동일한 데모 계정명으로 통일
        if (session.browseMode && !session.igUsername) session.igUsername = "greenroutine_official"
        return session
      },
    },
  }
}

// 정적 export — getServerSession(authOptions) 호출용. Facebook provider 없이도 세션 검증·읽기 동작.
// 기존 14개 import 사이트 호환.
export const authOptions: AuthOptions = buildCommonOptions()

// 동적 export — NextAuth 핸들러 전용. Meta 자격증명 캐시에서 매 요청 빌드.
export async function getAuthOptionsForNextAuth(): Promise<AuthOptions> {
  const meta = await credentialsCache.get()
  return buildCommonOptions(meta ?? undefined)
}
