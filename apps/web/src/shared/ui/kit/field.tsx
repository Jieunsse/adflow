import { useId } from "react"

import { cn } from "@shared/lib/cn"
import { Label } from "@shared/ui/kit/label"

/**
 * 입력 칸 묶음: 이름표, 도움말, 칸 바로 아래 오류(인라인 오류).
 * children 은 id 와 aria 속성을 받는 함수로 넘겨 칸과 오류 문구를 이어 준다.
 */
function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: string
  hint?: string
  error?: string
  className?: string
  children: (props: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => React.ReactNode
}) {
  const id = useId()
  const msgId = `${id}-msg`
  const msg = error ?? hint
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": msg ? msgId : undefined })}
      {msg && (
        <p id={msgId} className={cn("text-xs", error ? "text-destructive" : "text-muted-foreground")}>
          {msg}
        </p>
      )}
    </div>
  )
}

export { Field }
