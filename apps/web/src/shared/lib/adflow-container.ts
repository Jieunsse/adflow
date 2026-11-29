// shadcn 색 변수는 .adflow 안에만 있어서, 포털로 body 에 붙는 부품은 .adflow 안에 그려야 색이 잡힌다.
export function adflowContainer(): HTMLElement | undefined {
  if (typeof document === "undefined") return undefined
  return document.querySelector<HTMLElement>(".adflow") ?? undefined
}
