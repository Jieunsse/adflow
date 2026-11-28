import { cn } from "@shared/lib/cn"

/** 화면 맨 위의 얇은 진행 줄. 화면을 옮기는 중처럼 끝을 모를 때 active 를 켠다. */
function TopLoadingBar({ active, className }: { active: boolean; className?: string }) {
  if (!active) return null
  return (
    <div
      role="progressbar"
      aria-label="화면을 불러오고 있어요"
      className={cn("fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-primary/20", className)}
    >
      <div className="h-full w-1/3 animate-[top-loading_1.2s_ease-in-out_infinite] bg-primary motion-reduce:animate-none" />
      <style>{`@keyframes top-loading{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}`}</style>
    </div>
  )
}

export { TopLoadingBar }
