"use client"

import { useSyncExternalStore } from "react"

import { Popover, PopoverAnchor, PopoverContent } from "@shared/ui/kit/popover"
import { Button } from "@shared/ui/kit/button"

const noop = () => () => {}

/** 코치마크: 처음 쓰는 사람에게 버튼 하나를 가리켜 알려 준다. 본 적 있는지는 부모가 저장한다. */
function CoachMark({
  open,
  onDismiss,
  title,
  description,
  dismissLabel = "알겠어요",
  children,
}: {
  open: boolean
  onDismiss: () => void
  title: string
  description?: string
  dismissLabel?: string
  children: React.ReactNode
}) {
  // 처음부터 열린 채 그리면 서버 HTML 과 어긋나서(포털), 브라우저에 붙은 뒤에만 연다.
  const mounted = useSyncExternalStore(noop, () => true, () => false)
  return (
    <Popover open={open && mounted} onOpenChange={(o) => !o && onDismiss()}>
      <PopoverAnchor asChild>{children}</PopoverAnchor>
      <PopoverContent className="w-64 bg-foreground text-background" sideOffset={8}>
        <p className="text-sm font-semibold">{title}</p>
        {description && <p className="mt-1 text-xs text-background/70">{description}</p>}
        <div className="mt-3 flex justify-end">
          <Button size="sm" onClick={onDismiss}>
            {dismissLabel}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export { CoachMark }
