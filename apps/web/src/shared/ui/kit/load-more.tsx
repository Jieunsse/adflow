"use client"

import { useEffect, useEffectEvent, useRef } from "react"

import { Spinner } from "@shared/ui/kit/spinner"

/** 무한 스크롤: 목록 끝에 두면, 보이는 순간 onLoadMore 를 부른다. 다 불러왔으면 hasMore=false. */
function LoadMore({ onLoadMore, hasMore, loading }: { onLoadMore: () => void; hasMore: boolean; loading: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const onVisible = useEffectEvent(onLoadMore)

  useEffect(() => {
    const el = ref.current
    if (!el || !hasMore || loading) return
    const io = new IntersectionObserver(([entry]) => entry.isIntersecting && onVisible(), { rootMargin: "200px" })
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore, loading])

  if (!hasMore) return null
  return (
    <div ref={ref} className="flex justify-center py-4">
      {loading && <Spinner label="더 불러오고 있어요" />}
    </div>
  )
}

export { LoadMore }
