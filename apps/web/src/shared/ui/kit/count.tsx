import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@shared/lib/cn"

// 숫자 뱃지 (피그마 Count). 상태를 말하는 Badge 와 달리 "몇 개"만 보여 준다.
const countVariants = cva(
  "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold tabular-nums",
  {
    variants: {
      variant: {
        quiet: "bg-muted text-muted-foreground",
        primary: "bg-primary text-primary-foreground",
        warning: "bg-destructive text-destructive-foreground",
      },
    },
    defaultVariants: { variant: "quiet" },
  }
)

/** 99 를 넘으면 "99+". value 가 0 이면 그리지 않는다. dot 이면 숫자 없이 점만 그린다. */
function Count({
  value,
  dot,
  label,
  variant,
  className,
}: VariantProps<typeof countVariants> & { value?: number; dot?: boolean; label?: string; className?: string }) {
  if (dot) {
    return (
      <span role="status" aria-label={label ?? "새 소식이 있어요"} className={cn("inline-block size-2 rounded-full bg-destructive", className)} />
    )
  }
  if (!value) return null
  return (
    <span aria-label={label ?? `${value}개`} className={cn(countVariants({ variant }), className)}>
      {value > 99 ? "99+" : value}
    </span>
  )
}

export { Count, countVariants }
