import { cn } from "@shared/lib/cn"

/** 원형 진행. value 는 0~100. 가운데에 children(보통 "24%")을 둔다. */
function ProgressRing({
  value,
  size = 64,
  stroke = 6,
  label,
  className,
  children,
}: {
  value: number
  size?: number
  stroke?: number
  label: string
  className?: string
  children?: React.ReactNode
}) {
  const v = Math.min(100, Math.max(0, value))
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v)}
      className={cn("relative inline-grid place-items-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-muted" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v / 100)}
          className="stroke-primary transition-[stroke-dashoffset] duration-300"
        />
      </svg>
      <span className="absolute text-sm font-semibold">{children}</span>
    </div>
  )
}

export { ProgressRing }
