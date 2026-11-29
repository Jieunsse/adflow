import { notFound } from "next/navigation"

import Showcase from "./Showcase"

export const metadata = { title: "부품 모아보기", robots: { index: false } }

// 개발용 화면이라 운영 빌드에서는 열지 않는다. 로그인 가드에서 빠져 있으니(proxy.ts) 이 줄을 지우지 않는다.
export default function UiKitPage() {
  if (process.env.NODE_ENV === "production") notFound()
  return <Showcase />
}
