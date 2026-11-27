import { type HTMLAttributes } from "react";
import { cn } from "@shared/lib/cn";

export type ChipVariant =
  | "live"
  | "paused"
  | "review"
  | "ended"
  | "issue"
  | "neutral"
  | "obj-traffic"
  | "obj-conversion"
  | "obj-awareness"
  | "obj-leads"
  | "obj-engagement"
  | "obj-install"
  | "accent"
  | "success"
  | "warn"
  | "neg"
  | "violet";

// 상태 칩은 글자만 쓴다. 바탕·테두리·점을 두지 않고 글자 색과 굵기로만 구분한다 (크루런 디자인 규칙).
const BASE = "inline-flex items-center gap-1 font-semibold text-xs leading-none whitespace-nowrap";

const SIZE_SM = "text-[11px]";

const OBJ = "text-[var(--w-fg-neutral)]";
const VARIANT: Record<ChipVariant, string> = {
  live: "text-[var(--w-green-800)] dark:text-[var(--w-green-400)]",
  paused: "text-[var(--w-yellow-800)] dark:text-[#ffb24d]",
  review: "text-[var(--w-primary-press)] dark:text-[#6ea7ff]",
  ended: "text-[var(--w-fg-neutral)]",
  issue: "text-[var(--w-red-800)] dark:text-[#ff7a7a]",
  neutral: "text-[var(--w-fg-strong)]",
  "obj-traffic": OBJ,
  "obj-conversion": OBJ,
  "obj-awareness": OBJ,
  "obj-leads": OBJ,
  "obj-engagement": OBJ,
  "obj-install": OBJ,
  accent: "text-[var(--w-primary-press)]",
  success: "text-[var(--w-status-positive)]",
  warn: "text-[var(--w-status-cautionary)]",
  neg: "text-[var(--w-status-negative)]",
  violet: "text-[var(--w-accent-violet)]",
};

interface ChipProps extends HTMLAttributes<HTMLSpanElement> {
  variant: ChipVariant;
  size?: "sm";
}

export function Chip({ variant, size, className, children, ...props }: ChipProps) {
  return (
    <span className={cn(BASE, VARIANT[variant], size === "sm" && SIZE_SM, className)} {...props}>
      {children}
    </span>
  );
}
