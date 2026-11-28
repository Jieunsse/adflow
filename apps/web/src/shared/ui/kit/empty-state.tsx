import type { LucideIcon } from "lucide-react"

import { cn } from "@shared/lib/cn"

/**
 * 빈 화면 한 틀로 9가지(첫 사용·검색 결과 없음·거르기 결과 없음·연결 끊김·권한 필요·모두 끝남·지운 직후·오류·잠김)를 그린다.
 * 문구와 아이콘만 바꾼다. 제목 한 줄, 이유 한 줄, 버튼은 하나만.
 */
function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex flex-col items-center gap-2 px-6 py-12 text-center", className)}>
      {Icon && <Icon className="mb-2 size-10 text-muted-foreground" aria-hidden />}
      <p className="text-base font-semibold text-foreground">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

export { EmptyState }
