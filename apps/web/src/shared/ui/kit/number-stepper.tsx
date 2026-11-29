"use client"

import { Minus, Plus } from "lucide-react"

import { cn } from "@shared/lib/cn"
import { Button } from "@shared/ui/kit/button"

/** 수량 스테퍼: − 숫자 + . 값은 부모가 가진다. */
function NumberStepper({
  value,
  onChange,
  min = 0,
  max = Infinity,
  step = 1,
  label,
  className,
}: {
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
  label: string
  className?: string
}) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, v)))
  return (
    <div role="group" aria-label={label} className={cn("inline-flex items-center gap-1", className)}>
      <Button type="button" variant="outline" size="icon-sm" aria-label="하나 줄이기" disabled={value <= min} onClick={() => set(value - step)}>
        <Minus />
      </Button>
      <output aria-live="polite" className="min-w-10 text-center text-sm font-semibold tabular-nums">
        {value}
      </output>
      <Button type="button" variant="outline" size="icon-sm" aria-label="하나 늘리기" disabled={value >= max} onClick={() => set(value + step)}>
        <Plus />
      </Button>
    </div>
  )
}

export { NumberStepper }
