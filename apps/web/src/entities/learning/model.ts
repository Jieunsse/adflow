// 배운 것 기록 (기능 4, 정책서 14절). 서버 Learning 과 같은 모양이고, 거르기·묶기는 화면이 쓰는 순수 함수다.

export type LearningResult = "challenger_won" | "champion_won" | "no_difference" | "unjudgeable";
export type LearningStatus = "draft" | "confirmed" | "archived";

export interface Learning {
  id: string;
  tournamentId: string;
  productName?: string;
  roundIndex: number;
  axis?: string;
  hypothesis?: string;
  result: LearningResult;
  ctrA?: number;
  ctrB?: number;
  confidence?: number;
  spend?: number;
  sentence?: string;
  status: LearningStatus;
  archiveReason?: string;
  decidedBy?: string;
  decidedAt?: string;
  sentenceEditedBy?: string;
  sentenceEditedAt?: string;
  createdAt: string;
  startedAt?: string;
  championHeadline?: string;
  championText?: string;
  championImage?: string;
  challengerHeadline?: string;
  challengerText?: string;
  challengerImage?: string;
  impressionsA?: number;
  impressionsB?: number;
  clicksA?: number;
  clicksB?: number;
  usedCount?: number;
}

export interface SentenceEdit {
  id: string;
  editedBy: string;
  editedAt: string;
  before?: string;
  after?: string;
}

export type ResultFilter = "all" | "won" | "no_difference" | "unjudgeable";
export type PeriodFilter = "all" | "30" | "90" | "365";

export interface Filters {
  axis: "all" | "headline" | "primary_text";
  result: ResultFilter;
  period: PeriodFilter;
}

export const NO_FILTER: Filters = { axis: "all", result: "all", period: "all" };

const DAY = 24 * 60 * 60 * 1000;

/** 요소·결과·기간으로 거른다. now 를 받아 두어 시간에 기대지 않고 검증한다. */
export function filterLearnings(list: Learning[], f: Filters, now: number): Learning[] {
  return list.filter((l) => {
    if (f.axis !== "all" && (l.axis ?? "headline") !== f.axis) return false;
    if (f.result === "won" && l.result !== "challenger_won" && l.result !== "champion_won") return false;
    if ((f.result === "no_difference" || f.result === "unjudgeable") && l.result !== f.result) return false;
    if (f.period !== "all" && now - Date.parse(l.createdAt) > Number(f.period) * DAY) return false;
    return true;
  });
}

/**
 * 같은 요소(헤드라인·본문)를 다룬 다른 기록. 결과가 서로 다르면 둘 다 보여 주고 최근 것을 위에 둔다 (정책서 14.4).
 * 보관한 기록은 더 이상 맞지 않다고 본 것이라 뺀다.
 */
export function otherRecordsOfSameElement(all: Learning[], current: Learning): Learning[] {
  return all
    .filter((l) => l.id !== current.id && l.status !== "archived" && (l.axis ?? "headline") === (current.axis ?? "headline"))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** 두 소재의 클릭률 차이(%p). 값이 없으면 null. */
export function ctrDiff(l: Pick<Learning, "ctrA" | "ctrB">): number | null {
  return l.ctrA == null || l.ctrB == null ? null : Math.round(Math.abs(l.ctrB - l.ctrA) * 10) / 10;
}
