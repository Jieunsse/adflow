"use client"

import { Toaster as Sonner, toast } from "sonner"

// 토스트(잠깐 뜨고 사라지는 알림)와 스낵바(되돌리기 같은 행동 1개가 붙은 알림)를 함께 맡는다.
// 스낵바: toast("일정을 삭제했어요", { action: { label: "되돌리기", onClick } })
// 레이아웃의 .adflow 안에 한 번만 둔다. 포털이 아니라 놓인 자리에 그려져서 색 변수가 잡힌다.
function Toaster(props: React.ComponentProps<typeof Sonner>) {
  return (
    <Sonner
      position="bottom-center"
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "group flex w-full items-center gap-3 rounded-xl bg-foreground px-4 py-3 text-sm text-background shadow-lg",
          description: "text-background/70",
          actionButton: "ml-auto shrink-0 font-semibold text-background underline-offset-4 hover:underline",
          cancelButton: "shrink-0 text-background/70",
        },
      }}
      {...props}
    />
  )
}

export { Toaster, toast }
