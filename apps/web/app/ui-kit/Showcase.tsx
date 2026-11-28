"use client"

import { useState } from "react"
import {
  CheckCircle2,
  Inbox,
  Info,
  Lock,
  RotateCcw,
  SearchX,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  TriangleAlert,
  WifiOff,
} from "lucide-react"

import { AgentSteps, Citation, ResponseFeedback, StreamingText, SuggestedPrompts, ThinkingIndicator, type Feedback } from "@shared/ui/kit/ai"
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/kit/alert"
import { Avatar, AvatarFallback } from "@shared/ui/kit/avatar"
import { Badge } from "@shared/ui/kit/badge"
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@shared/ui/kit/breadcrumb"
import { Button } from "@shared/ui/kit/button"
import { Checkbox } from "@shared/ui/kit/checkbox"
import { CoachMark } from "@shared/ui/kit/coach-mark"
import { Count } from "@shared/ui/kit/count"
import { DatePicker } from "@shared/ui/kit/date-picker"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@shared/ui/kit/dialog"
import { EmptyState } from "@shared/ui/kit/empty-state"
import { Field } from "@shared/ui/kit/field"
import { FileDropzone, FileRow } from "@shared/ui/kit/file-attachment"
import { Input } from "@shared/ui/kit/input"
import { Label } from "@shared/ui/kit/label"
import { LoadMore } from "@shared/ui/kit/load-more"
import { NumberStepper } from "@shared/ui/kit/number-stepper"
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "@shared/ui/kit/pagination"
import { Progress } from "@shared/ui/kit/progress"
import { ProgressRing } from "@shared/ui/kit/progress-ring"
import { RadioGroup, RadioGroupItem } from "@shared/ui/kit/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@shared/ui/kit/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@shared/ui/kit/sheet"
import { Skeleton } from "@shared/ui/kit/skeleton"
import { Slider } from "@shared/ui/kit/slider"
import { Spinner } from "@shared/ui/kit/spinner"
import { Switch } from "@shared/ui/kit/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@shared/ui/kit/tabs"
import { Textarea } from "@shared/ui/kit/textarea"
import { Toaster, toast } from "@shared/ui/kit/toaster"
import { ToggleGroup, ToggleGroupItem } from "@shared/ui/kit/toggle-group"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@shared/ui/kit/tooltip"
import { TopLoadingBar } from "@shared/ui/kit/top-loading-bar"

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 rounded-xl border bg-background p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function Item({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2">
      <p className="text-xs font-medium text-muted-foreground">{name}</p>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  )
}

const empties = [
  { icon: Inbox, title: "아직 만든 실험이 없어요", description: "첫 실험을 만들면 여기에 모여요.", action: "실험 만들기" },
  { icon: SearchX, title: "검색 결과가 없어요", description: "다른 낱말로 찾아보세요." },
  { icon: SlidersHorizontal, title: "조건에 맞는 항목이 없어요", description: "거르기 조건을 줄여 보세요.", action: "조건 지우기" },
  { icon: WifiOff, title: "인터넷 연결이 끊겼어요", description: "연결되면 자동으로 다시 불러와요." },
  { icon: ShieldAlert, title: "광고 계정 권한이 필요해요", description: "Meta 계정을 연결하면 성과를 볼 수 있어요.", action: "연결하기" },
  { icon: CheckCircle2, title: "오늘 승인할 것을 모두 끝냈어요", description: "새 요청이 오면 알려 드려요." },
  { icon: Trash2, title: "메모를 지웠어요", description: "지운 메모는 30일 동안 되살릴 수 있어요.", action: "되살리기" },
  { icon: TriangleAlert, title: "불러오지 못했어요", description: "잠시 뒤 다시 시도해 주세요.", action: "다시 시도하기" },
  { icon: Lock, title: "팀장만 볼 수 있어요", description: "필요하면 팀장에게 권한을 요청하세요." },
]

export default function Showcase() {
  const [stepper, setStepper] = useState(1)
  const [date, setDate] = useState<Date>()
  const [files, setFiles] = useState<File[]>([])
  const [coach, setCoach] = useState(true)
  const [feedback, setFeedback] = useState<Feedback>(null)
  const [topBar, setTopBar] = useState(false)
  const [saving, setSaving] = useState(false)
  const [email, setEmail] = useState("woody@mail")
  const [list, setList] = useState(10)
  const [loadingMore, setLoadingMore] = useState(false)

  return (
    <TooltipProvider delayDuration={200}>
      <div className="adflow min-h-screen bg-muted text-foreground">
        <TopLoadingBar active={topBar} />
        <Toaster />
        <div className="mx-auto grid max-w-4xl gap-6 px-6 py-10">
          <h1 className="text-2xl font-bold">부품 모아보기</h1>

          <Section title="알림과 피드백">
            <Item name="토스트 · 스낵바">
              <Button variant="outline" onClick={() => toast("찜 목록에 저장했어요")}>토스트 띄우기</Button>
              <Button
                variant="outline"
                onClick={() =>
                  toast("일정을 삭제했어요", { action: { label: "되돌리기", onClick: () => toast("되돌렸어요") } })
                }
              >
                스낵바 띄우기
              </Button>
            </Item>
            <Item name="안내 띠 (Alert)">
              <div className="grid w-full gap-2">
                {(["progress", "waiting", "blocked", "done"] as const).map((v) => (
                  <Alert key={v} variant={v}>
                    <Info className="size-4" />
                    <AlertTitle>
                      {{ progress: "실험이 돌고 있어요", waiting: "승인을 기다려요", blocked: "하루 예산 상한을 넘었어요", done: "실험이 끝났어요" }[v]}
                    </AlertTitle>
                    <AlertDescription>안내 띠는 화면 위쪽에 한 줄로 둬요.</AlertDescription>
                  </Alert>
                ))}
              </div>
            </Item>
            <Item name="모달 · 아래에서 올라오는 창 · 오른쪽 패널 · 서랍">
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="outline">모달</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>결제할까요?</DialogTitle>
                    <DialogDescription>결제 후엔 취소 수수료가 있어요.</DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button variant="outline">취소</Button>
                    </DialogClose>
                    <Button>결제하기</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              {(["bottom", "right", "left"] as const).map((side) => (
                <Sheet key={side}>
                  <SheetTrigger asChild>
                    <Button variant="outline">{{ bottom: "바텀시트", right: "오른쪽 패널", left: "서랍" }[side]}</Button>
                  </SheetTrigger>
                  <SheetContent side={side}>
                    <SheetHeader>
                      <SheetTitle>{{ bottom: "공유하기", right: "배운 것 상세", left: "메뉴" }[side]}</SheetTitle>
                      <SheetDescription>내용 자리예요.</SheetDescription>
                    </SheetHeader>
                  </SheetContent>
                </Sheet>
              ))}
            </Item>
            <Item name="인라인 오류">
              <Field
                label="이메일"
                className="w-72"
                error={/^\S+@\S+\.\S+$/.test(email) ? undefined : "이메일 형식을 확인해 주세요"}
              >
                {(p) => <Input {...p} value={email} onChange={(e) => setEmail(e.target.value)} />}
              </Field>
            </Item>
            <Item name="툴팁 · 코치마크 · 뱃지">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="저축률 기준">
                    <Info />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>최근 3개월 지출 기준이에요</TooltipContent>
              </Tooltip>
              <CoachMark open={coach} onDismiss={() => setCoach(false)} title="여기서 계좌를 연결해요">
                <Button variant="outline" onClick={() => setCoach(true)}>코치마크 다시 보기</Button>
              </CoachMark>
              <Count value={3} variant="warning" label="새 알림 3개" />
              <Count value={128} variant="primary" />
              <Count value={2} />
              <Count dot />
              <Badge variant="progress">진행 중</Badge>
            </Item>
          </Section>

          <Section title="로딩">
            <Item name="스피너 · 버튼 로딩 · 상단 로딩 바">
              <Spinner />
              <Button
                loading={saving}
                onClick={() => {
                  setSaving(true)
                  setTimeout(() => setSaving(false), 1500)
                }}
              >
                저장하기
              </Button>
              <Button variant="outline" onClick={() => setTopBar((v) => !v)}>
                상단 로딩 바 {topBar ? "끄기" : "켜기"}
              </Button>
            </Item>
            <Item name="스켈레톤">
              <div className="grid w-72 gap-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-24 w-full rounded-xl" />
              </div>
            </Item>
            <Item name="진행 막대 · 원형 진행">
              <Progress value={60} className="w-72" aria-label="예산 사용률" />
              <ProgressRing value={24} label="이번 달 저축 목표">24%</ProgressRing>
            </Item>
          </Section>

          <Section title="입력 폼">
            <Item name="텍스트 필드 · 긴 글">
              <Input placeholder="캠페인 이름" className="w-60" />
              <Input placeholder="못 쓰는 칸" disabled className="w-60" />
              <Textarea placeholder="가설을 적어 주세요" className="w-full" />
            </Item>
            <Item name="셀렉트 · 세그먼트">
              <Select>
                <SelectTrigger className="w-48" aria-label="기간">
                  <SelectValue placeholder="기간을 골라요" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7">최근 7일</SelectItem>
                  <SelectItem value="30">최근 30일</SelectItem>
                </SelectContent>
              </Select>
              <ToggleGroup type="single" defaultValue="week" variant="outline" aria-label="보기 단위">
                <ToggleGroupItem value="week">주간</ToggleGroupItem>
                <ToggleGroupItem value="month">월간</ToggleGroupItem>
              </ToggleGroup>
            </Item>
            <Item name="스위치 · 체크박스 · 라디오">
              <div className="flex items-center gap-2">
                <Switch id="auto" defaultChecked />
                <Label htmlFor="auto">자동 멈춤</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox id="agree" />
                <Label htmlFor="agree">알림 받기</Label>
              </div>
              <RadioGroup defaultValue="a" className="flex gap-4" aria-label="피드 비율">
                {["1:1", "4:5"].map((r, i) => (
                  <div key={r} className="flex items-center gap-2">
                    <RadioGroupItem value={i ? "b" : "a"} id={`r${i}`} />
                    <Label htmlFor={`r${i}`}>{r}</Label>
                  </div>
                ))}
              </RadioGroup>
            </Item>
            <Item name="슬라이더 · 수량 스테퍼 · 날짜 선택">
              <Slider defaultValue={[50]} max={100} className="w-48" aria-label="하루 예산" />
              <NumberStepper value={stepper} onChange={setStepper} min={1} max={9} label="인원" />
              <div className="w-60">
                <DatePicker value={date} onChange={setDate} />
              </div>
            </Item>
            <Item name="파일 첨부">
              <div className="grid w-full gap-2">
                <FileDropzone onFiles={(f) => setFiles((prev) => [...prev, ...f])} hint="이미지는 6장까지 올릴 수 있어요" />
                {files.map((f, i) => (
                  <FileRow key={i} file={f} onRemove={() => setFiles((prev) => prev.filter((_, j) => j !== i))} />
                ))}
              </div>
            </Item>
          </Section>

          <Section title="이동 구조">
            <Item name="상단 탭">
              <Tabs defaultValue="draft" className="w-full">
                <TabsList>
                  <TabsTrigger value="draft">초안 <Count value={3} className="ml-1" /></TabsTrigger>
                  <TabsTrigger value="done">확정</TabsTrigger>
                </TabsList>
                <TabsContent value="draft" className="text-sm text-muted-foreground">초안 목록이에요.</TabsContent>
                <TabsContent value="done" className="text-sm text-muted-foreground">확정 목록이에요.</TabsContent>
              </Tabs>
            </Item>
            <Item name="브레드크럼">
              <Breadcrumb>
                <BreadcrumbList>
                  <BreadcrumbItem>
                    <BreadcrumbLink href="#">실험</BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbPage>여름 할인 실험</BreadcrumbPage>
                  </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
            </Item>
            <Item name="페이지네이션">
              <Pagination>
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious href="#" />
                  </PaginationItem>
                  {[1, 2, 3].map((n) => (
                    <PaginationItem key={n}>
                      <PaginationLink href="#" isActive={n === 1}>{n}</PaginationLink>
                    </PaginationItem>
                  ))}
                  <PaginationItem>
                    <PaginationNext href="#" />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </Item>
            <Item name="무한 스크롤">
              <div className="h-40 w-72 overflow-auto rounded-lg border">
                {Array.from({ length: list }, (_, i) => (
                  <p key={i} className="border-b px-3 py-2 text-sm">항목 {i + 1}</p>
                ))}
                <LoadMore
                  hasMore={list < 40}
                  loading={loadingMore}
                  onLoadMore={() => {
                    setLoadingMore(true)
                    setTimeout(() => {
                      setList((n) => n + 10)
                      setLoadingMore(false)
                    }, 600)
                  }}
                />
              </div>
            </Item>
          </Section>

          <Section title="빈 화면">
            <div className="grid gap-4 sm:grid-cols-3">
              {empties.map((e) => (
                <EmptyState
                  key={e.title}
                  icon={e.icon}
                  title={e.title}
                  description={e.description}
                  action={e.action && <Button size="sm" variant="outline">{e.action}</Button>}
                  className="rounded-xl border px-4 py-8"
                />
              ))}
            </div>
          </Section>

          <Section title="AI 화면">
            <Item name="생각 중 표시 · 스트리밍 답변">
              <ThinkingIndicator label="지난 실험을 살펴보고 있어요" />
              <StreamingText streaming text="지난달 4:5 피드가 1:1보다 클릭률이 높았어요" />
            </Item>
            <Item name="추천 질문 칩">
              <SuggestedPrompts prompts={["이번 주 성과 요약해 줘", "다음 실험 추천해 줘"]} onPick={(p) => toast(p)} />
            </Item>
            <Item name="출처 표시 · 답변 피드백 · 다시 생성">
              <p className="text-sm">
                할인 문구를 앞에 둔 소재가 더 잘됐어요
                <Citation index={1} title="여름 할인 실험 결과" href="#" />
              </p>
              <ResponseFeedback value={feedback} onChange={setFeedback} />
              <Button variant="ghost" size="sm">
                <RotateCcw />
                다시 만들기
              </Button>
            </Item>
            <Item name="에이전트 단계">
              <AgentSteps
                steps={[
                  { label: "광고 계정에서 성과를 가져왔어요", status: "done" },
                  { label: "지난 실험과 비교하고 있어요", status: "running" },
                  { label: "다음 실험을 제안할게요", status: "waiting" },
                ]}
              />
            </Item>
            <Item name="사람 표시">
              <Avatar>
                <AvatarFallback>우디</AvatarFallback>
              </Avatar>
            </Item>
          </Section>
        </div>
      </div>
    </TooltipProvider>
  )
}
