import { Loader2 } from "lucide-react"

import { cn } from "@shared/lib/cn"

/** 도는 표시. 얼마나 걸릴지 모를 때 쓴다. 화면 읽기 프로그램에는 label 을 읽어 준다. */
function Spinner({ className, label = "불러오고 있어요" }: { className?: string; label?: string }) {
  return (
    <span role="status" className={cn("inline-flex text-muted-foreground", className)}>
      <Loader2 className="size-5 animate-spin" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  )
}

export { Spinner }
