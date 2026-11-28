"use client"

import { useId, useState } from "react"
import { FileText, Upload, X } from "lucide-react"

import { cn } from "@shared/lib/cn"
import { Button } from "@shared/ui/kit/button"

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`
}

/** 파일 올리는 곳: 눌러서 고르거나 끌어다 놓는다. 고른 파일은 onFiles 로만 넘기고, 목록은 부모가 가진다. */
function FileDropzone({
  onFiles,
  accept,
  multiple = true,
  hint,
  className,
}: {
  onFiles: (files: File[]) => void
  accept?: string
  multiple?: boolean
  hint?: string
  className?: string
}) {
  const id = useId()
  const [over, setOver] = useState(false)
  return (
    <label
      htmlFor={id}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        onFiles(Array.from(e.dataTransfer.files))
      }}
      className={cn(
        "flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed border-input px-4 py-6 text-center text-sm transition-colors hover:bg-accent focus-within:ring-2 focus-within:ring-ring",
        over && "border-primary bg-secondary",
        className
      )}
    >
      <Upload className="size-5 text-muted-foreground" aria-hidden />
      <span className="font-medium">파일을 끌어다 놓거나 눌러서 골라요</span>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      <input
        id={id}
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        onChange={(e) => {
          onFiles(Array.from(e.target.files ?? []))
          e.target.value = ""
        }}
      />
    </label>
  )
}

/** 올린 파일 한 줄: 이름, 크기, 빼기 버튼. */
function FileRow({ file, onRemove, className }: { file: { name: string; size: number }; onRemove?: () => void; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm", className)}>
      <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{file.name}</span>
      <span className="text-xs text-muted-foreground">{formatSize(file.size)}</span>
      {onRemove && (
        <Button variant="ghost" size="icon-sm" aria-label={`${file.name} 빼기`} onClick={onRemove}>
          <X />
        </Button>
      )}
    </div>
  )
}

export { FileDropzone, FileRow }
