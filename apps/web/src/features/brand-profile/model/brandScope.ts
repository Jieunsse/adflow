// "내 담당 브랜드 전체"를 고를 수 있는 화면 (기능명세 1.2). 그 밖의 화면은 브랜드 하나씩만 본다.

const ALL_BRANDS_PATHS = ["/dashboard", "/approvals", "/clients/time"];

export function supportsAllBrands(pathname: string): boolean {
  return ALL_BRANDS_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
}
