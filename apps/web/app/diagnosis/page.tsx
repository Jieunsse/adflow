// 무료 진단 신청 (Landing-adflow.md 6절). 첫 화면의 버튼과 Meta 광고가 이 주소로 온다.
// 들어온 주소의 utm 값은 묻지 않고 함께 저장해 "문의 경로"를 센다.

import { DiagnosisForm } from "./DiagnosisForm";

export const metadata = {
  title: "무료 진단 신청 — AdFlow",
  description: "우리 브랜드 Meta 광고를 무료로 진단받아 보세요.",
};

type Search = Record<string, string | string[] | undefined>;

export default async function DiagnosisPage({ searchParams }: { searchParams: Promise<Search> }) {
  const q = await searchParams;
  const one = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : undefined);
  return <DiagnosisForm utm={{ utmSource: one("utm_source"), utmMedium: one("utm_medium"), utmCampaign: one("utm_campaign") }} />;
}
