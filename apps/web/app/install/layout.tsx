import type { Viewport } from "next";

export const viewport: Viewport = { width: 1440 };

export default function InstallLayout({ children }: { children: React.ReactNode }) {
  return <div className="adflow [font-family:var(--w-font-sans)] [color:var(--w-fg-normal)] text-[14px]">{children}</div>;
}
