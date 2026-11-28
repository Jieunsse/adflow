"use client"

import { Check, Circle, Loader2, ThumbsDown, ThumbsUp, X } from "lucide-react"

import { cn } from "@shared/lib/cn"
import { Button } from "@shared/ui/kit/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@shared/ui/kit/tooltip"

/** 생각 중 표시: 답을 만들기 전, 무엇을 하고 있는지 한 줄로 알린다. */
function ThinkingIndicator({ label = "생각하고 있어요", className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cn("inline-flex items-center gap-2 text-sm text-muted-foreground", className)}>
      <span className="flex gap-1" aria-hidden>
        {[0, 150, 300].map((d) => (
          <span
            key={d}
            className="size-1.5 animate-bounce rounded-full bg-muted-foreground motion-reduce:animate-none"
            style={{ animationDelay: `${d}ms` }}
          />
        ))}
      </span>
      {label}
    </div>
  )
}

/** 스트리밍 답변: 글자가 들어오는 동안 끝에 커서를 깜빡인다. 글자는 부모가 이어 붙여 넘긴다. */
function StreamingText({ text, streaming, className }: { text: string; streaming: boolean; className?: string }) {
  return (
    <p aria-live="polite" aria-busy={streaming} className={cn("whitespace-pre-wrap text-sm leading-relaxed", className)}>
      {text}
      {streaming && (
        <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 animate-pulse bg-foreground" aria-hidden />
      )}
    </p>
  )
}

/** 추천 질문 칩: 누르면 그 문장으로 바로 묻는다. */
function SuggestedPrompts({ prompts, onPick, className }: { prompts: string[]; onPick: (p: string) => void; className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {prompts.map((p) => (
        <Button key={p} variant="outline" size="sm" className="rounded-full" onClick={() => onPick(p)}>
          {p}
        </Button>
      ))}
    </div>
  )
}

/** 출처 표시: 문장 끝 작은 번호. 마우스를 올리면 출처 이름, 누르면 출처로 간다. */
function Citation({ index, title, href }: { index: number; title: string; href: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          aria-label={`출처 ${index}: ${title}`}
          className="mx-0.5 inline-flex h-4 min-w-4 -translate-y-1 items-center justify-center rounded bg-muted px-1 text-xs font-semibold text-muted-foreground no-underline hover:bg-accent"
        >
          {index}
        </a>
      </TooltipTrigger>
      <TooltipContent>{title}</TooltipContent>
    </Tooltip>
  )
}

type Feedback = "up" | "down" | null

/** 답변 피드백: 좋아요·싫어요 중 하나. 같은 것을 다시 누르면 취소된다. */
function ResponseFeedback({ value, onChange, className }: { value: Feedback; onChange: (v: Feedback) => void; className?: string }) {
  const item = (v: "up" | "down", label: string, Icon: typeof ThumbsUp) => (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      aria-pressed={value === v}
      className={cn(value === v && "text-primary")}
      onClick={() => onChange(value === v ? null : v)}
    >
      <Icon className={cn(value === v && "fill-current")} />
    </Button>
  )
  return (
    <div className={cn("inline-flex gap-1", className)}>
      {item("up", "도움이 됐어요", ThumbsUp)}
      {item("down", "도움이 안 됐어요", ThumbsDown)}
    </div>
  )
}

type AgentStep = { label: string; status: "done" | "running" | "waiting" | "failed" }

const stepIcon = {
  done: <Check className="size-4 text-status-done-fg" aria-hidden />,
  running: <Loader2 className="size-4 animate-spin text-status-progress-fg" aria-hidden />,
  waiting: <Circle className="size-4 text-muted-foreground" aria-hidden />,
  failed: <X className="size-4 text-status-blocked-fg" aria-hidden />,
}
const stepText = { done: "끝났어요", running: "하고 있어요", waiting: "기다려요", failed: "멈췄어요" }

/** 에이전트 단계: AI가 하는 일을 순서대로 보여 준다. 번호 원과 잇는 선은 쓰지 않는다(디자인 시스템 12.4.1). */
function AgentSteps({ steps, className }: { steps: AgentStep[]; className?: string }) {
  return (
    <ol className={cn("grid gap-2 text-sm", className)}>
      {steps.map((s, i) => (
        <li key={i} className={cn("flex items-center gap-2", s.status === "waiting" && "text-muted-foreground")}>
          {stepIcon[s.status]}
          <span>{s.label}</span>
          <span className="sr-only">{stepText[s.status]}</span>
        </li>
      ))}
    </ol>
  )
}

export { ThinkingIndicator, StreamingText, SuggestedPrompts, Citation, ResponseFeedback, AgentSteps }
export type { AgentStep, Feedback }
