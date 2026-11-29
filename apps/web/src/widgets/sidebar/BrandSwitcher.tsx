"use client";

// 왼쪽 메뉴 맨 위 브랜드 고르기 (기능명세 1.2). 목록은 "내 담당 브랜드 전체" → 내 담당 → 다른 브랜드 순이고,
// 브랜드마다 승인 대기 수를 작은 숫자로 보여 준다.

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Icon from "@shared/ui/Icon";
import { cn } from "@shared/lib/cn";
import { useBrandProfileStorage } from "@features/brand-profile/model/useBrandProfileStorage";
import { ALL_BRANDS, setAllBrandsActive, useActiveScope } from "@features/brand-profile/model/brandProfileStore";
import { supportsAllBrands } from "@features/brand-profile/model/brandScope";
import {
  brandOverviewKey,
  fetchBrandOverview,
  personName,
  splitForPicker,
  type BrandOverview,
} from "@features/brand-profile/model/brandOverview";

function Row({
  title,
  sub,
  count,
  active,
  disabled,
  hint,
  onPick,
}: {
  title: string;
  sub?: string;
  count?: number;
  active: boolean;
  disabled?: boolean;
  hint?: string;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      disabled={disabled}
      onClick={onPick}
      className={cn(
        "flex items-center gap-2 w-full px-3 py-2 rounded-lg border-none text-left transition-colors duration-[120ms]",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-[var(--w-bg-neutral)]",
        active ? "bg-[var(--w-bg-neutral)]" : "bg-transparent",
      )}
    >
      <span className="flex-1 min-w-0">
        <span className="block font-semibold text-[13px] leading-[1.3] text-[var(--w-fg-strong)] truncate">{title}</span>
        {(sub || hint) && (
          <span className="block font-medium text-[11px] leading-[1.3] text-[var(--w-fg-neutral)] truncate">{hint ?? sub}</span>
        )}
      </span>
      {count != null && count > 0 && (
        <span
          className="font-semibold text-[11px] leading-none [font-family:var(--w-font-mono)] px-[7px] py-[3px] rounded-full bg-[var(--w-status-cautionary-soft)] text-[var(--w-status-cautionary)]"
          title="승인 대기"
        >
          {count}
        </span>
      )}
      {active && <Icon name="check" size={14} />}
    </button>
  );
}

export default function BrandSwitcher() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const browseMode = !!session?.browseMode;
  const queryClient = useQueryClient();
  const { profiles, activeId, setActiveId } = useBrandProfileStorage();
  const scope = useActiveScope();
  const overviewQ = useQuery({
    queryKey: brandOverviewKey,
    queryFn: fetchBrandOverview,
    enabled: !!session && !browseMode,
    retry: false,
  });

  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  // 서버 요약이 없으면(둘러보기·불러오는 중) 프로필 목록으로 이름만 보여 준다.
  const items: BrandOverview[] =
    overviewQ.data ??
    profiles.map((p) => ({
      id: p.id, name: p.name, managerEmail: null, mine: false,
      adAccountReady: false, profileReady: false, rulesReady: false, planReady: false,
      activeExperiments: 0, pendingApprovals: 0,
    }));
  const { mine, others } = splitForPicker(items);
  const allOk = supportsAllBrands(pathname);
  // 화면이 실제로 전체 보기인지는 주소의 scope=mine 이 정한다.
  const allActive = allOk && scope === ALL_BRANDS && searchParams.get("scope") === "mine";
  const current = items.find((b) => b.id === activeId);

  if (profiles.length === 0 && items.length === 0) return null;

  // "내 담당 브랜드 전체"는 화면 주소의 scope=mine 으로 서버에 전달된다 (오늘 할 일, 광고 승인 대기, 작업 시간).
  function goScope(on: boolean) {
    const q = new URLSearchParams(searchParams.toString());
    if (on) q.set("scope", "mine");
    else q.delete("scope");
    const qs = q.toString();
    router.push(`${pathname}${qs ? `?${qs}` : ""}`);
  }

  function pick(id: string) {
    setActiveId(id);
    setOpen(false);
    if (searchParams.get("scope")) goScope(false);
    // 지금 화면의 데이터가 새 브랜드 기준으로 다시 읽히게 한다.
    void queryClient.invalidateQueries();
  }

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 w-full px-3 py-2.5 rounded-xl border border-[var(--w-line-normal)] bg-[var(--w-bg-elevated)] cursor-pointer text-left hover:border-[var(--w-fg-strong)] transition-colors duration-[120ms]"
      >
        <span className="flex-1 min-w-0">
          <span className="block font-semibold text-[10.5px] leading-none text-[var(--w-fg-alternative)] mb-1">브랜드</span>
          <span className="block font-bold text-[14px] leading-[1.3] text-[var(--w-fg-strong)] truncate">
            {allActive ? "내 담당 브랜드 전체" : (current?.name ?? "브랜드를 골라 주세요")}
          </span>
          {!allActive && current && (
            <span className="block font-medium text-[11.5px] leading-[1.3] text-[var(--w-fg-neutral)] truncate">
              담당 {personName(current.managerEmail)}
            </span>
          )}
        </span>
        <Icon name="chev-down" size={14} />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1.5 z-40 max-h-[60vh] overflow-y-auto p-1.5 rounded-xl border border-[var(--w-line-normal)] bg-[var(--w-bg-elevated)] shadow-[var(--w-shadow-emphasize)]"
        >
          <Row
            title="내 담당 브랜드 전체"
            hint={allOk ? undefined : "오늘 할 일, 광고 승인 대기, 작업 시간에서 쓸 수 있어요"}
            active={allActive}
            disabled={!allOk}
            count={mine.reduce((n, b) => n + b.pendingApprovals, 0)}
            onPick={() => {
              setAllBrandsActive();
              setOpen(false);
              goScope(true);
              void queryClient.invalidateQueries();
            }}
          />
          {mine.length > 0 && <div className="px-3 pt-2 pb-1 font-semibold text-[10.5px] text-[var(--w-fg-alternative)]">내 담당</div>}
          {mine.map((b) => (
            <Row key={b.id} title={b.name} sub={`담당 ${personName(b.managerEmail)}`} count={b.pendingApprovals} active={!allActive && b.id === activeId} onPick={() => pick(b.id)} />
          ))}
          {others.length > 0 && <div className="px-3 pt-2 pb-1 font-semibold text-[10.5px] text-[var(--w-fg-alternative)]">다른 브랜드</div>}
          {others.map((b) => (
            <Row key={b.id} title={b.name} sub={`담당 ${personName(b.managerEmail)}`} count={b.pendingApprovals} active={!allActive && b.id === activeId} onPick={() => pick(b.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
