import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@shared/lib/cn"

// 상태 배지 (피그마 Status Badge). 바탕·테두리 없이 글자만 쓴다. 색만으로 알리지 않도록 글자를 항상 넣는다.
const badgeVariants = cva(
  "inline-flex items-center gap-1 text-xs font-semibold",
  {
    variants: {
      variant: {
        blocked: "text-status-blocked-fg",
        waiting: "text-status-waiting-fg",
        progress: "text-status-progress-fg",
        done: "text-status-done-fg",
        quiet: "text-status-quiet-fg",
      },
    },
    defaultVariants: {
      variant: "quiet",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
