import { ImageResponse } from "next/og";

export const alt = "AdFlow 소개";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", padding: "64px 72px", background: "#171719", color: "#f7f7f8", fontFamily: "Arial, sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 28, fontWeight: 800 }}>
          <div style={{ display: "flex", width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 10, background: "#0066ff", color: "white", fontSize: 24 }}>A</div>
          AdFlow
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 22, fontWeight: 600, color: "rgba(247,247,248,0.70)" }}>매주 실험하고, 결과를 기록으로 남기는 광고 대행</div>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 60, fontWeight: 700, lineHeight: 1.3, letterSpacing: "-0.03em" }}>
            <span>광고비를 쓸수록,</span>
            <span>브랜드의 노하우가 쌓입니다</span>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
