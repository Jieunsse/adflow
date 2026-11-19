// 광고 계정 고르기 규칙 (기능명세 10-3). 계정 하나는 브랜드 하나에만 연결한다.

export interface AccountOption {
  id: string;
  name: string;
  /** 다른 브랜드에 이미 연결돼 있으면 그 브랜드 이름. */
  linkedTo?: string;
}

/** 이 브랜드 자신에게 연결된 계정은 다른 브랜드에 연결된 것으로 보지 않는다. */
export function accountOptions(
  accounts: { id: string; name: string }[],
  links: { brandId: string; adAccountId?: string }[],
  selfBrandId: string,
  brandName: (brandId: string) => string,
): AccountOption[] {
  return accounts.map((a) => {
    const other = links.find((l) => l.adAccountId === a.id && l.brandId !== selfBrandId);
    return { id: a.id, name: a.name, linkedTo: other ? brandName(other.brandId) : undefined };
  });
}

/** 번호만 넣거나 act_ 를 붙여 넣어도 같은 계정으로 본다. 숫자가 아니면 null. */
export function normalizeAdAccountId(input: string): string | null {
  const digits = input.trim().replace(/^act_/i, "");
  return /^\d{5,20}$/.test(digits) ? `act_${digits}` : null;
}

export const PARTNER_SHARE_GUIDE =
  "광고 계정을 공유해 주세요. Meta 비즈니스 설정 > 파트너 > 파트너 추가에서 AdFlow 운영팀의 비즈니스 ID로 광고 계정과 페이지를 공유하면 돼요.";
