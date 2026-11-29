"use client";

// 배운 것 상세 오른쪽 패널 (기능명세 4-2). 숫자와 결과는 보여 주기만 하고, 문장만 고친다.
// 같은 요소의 다른 기록은 결과가 달라도 둘 다 보여 주고 최근 것을 위에 둔다 (정책서 14.4).

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@shared/ui/Button";
import { Card } from "@shared/ui/Card";
import { Chip, type ChipVariant } from "@shared/ui/Chip";
import { ctrDiff, type Learning, type LearningResult, type SentenceEdit } from "@entities/learning/model";

export const RESULT: Record<LearningResult, { label: string; variant: ChipVariant }> = {
  challenger_won: { label: "도전 소재 이김", variant: "success" },
  champion_won: { label: "기준 소재 이김", variant: "accent" },
  no_difference: { label: "차이 없음", variant: "neutral" },
  unjudgeable: { label: "판정 불가", variant: "warn" },
};

const INPUT = "w-full rounded-lg border border-[var(--w-line-normal)] p-3 text-[14px] text-[var(--w-fg-strong)] bg-[var(--w-bg-elevated)]";
const date = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("ko-KR") : "—");
const when = (iso: string) => new Date(iso).toLocaleString("ko-KR");

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 font-medium text-[13px]">
      <span className="w-20 shrink-0 text-[var(--w-fg-neutral)]">{label}</span>
      <span className="text-[var(--w-fg-strong)]">{children}</span>
    </div>
  );
}

function Creative({ title, headline, text, image, ctr, impressions, clicks }: {
  title: string; headline?: string; text?: string; image?: string; ctr?: number; impressions?: number; clicks?: number;
}) {
  return (
    <div className="flex-1 min-w-0 rounded-lg border border-[var(--w-line-normal)] p-3 flex flex-col gap-1.5">
      <span className="font-semibold text-[12px] text-[var(--w-fg-neutral)]">{title}</span>
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" className="w-full h-24 rounded object-cover" />
      )}
      <span className="font-semibold text-[13px] text-[var(--w-fg-strong)]">{headline ?? "—"}</span>
      {text && <span className="font-medium text-[12px] text-[var(--w-fg-neutral)] line-clamp-3">{text}</span>}
      <span className="font-medium text-[12px] text-[var(--w-fg-strong)]">
        노출 {impressions?.toLocaleString("ko-KR") ?? "—"}회 중 {clicks?.toLocaleString("ko-KR") ?? "—"}번 클릭했고 클릭률은 {ctr?.toFixed(1) ?? "—"}%예요
      </span>
    </div>
  );
}

export function LearningDetailPanel({ l, others, canDecide, onClose, onSave, onConfirm, onArchive, onOpenOther }: {
  l: Learning;
  others: Learning[];
  canDecide: boolean;
  onClose: () => void;
  onSave: (sentence: string) => void;
  onConfirm: () => void;
  onArchive: (reason: string) => void;
  onOpenOther: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(l.sentence ?? "");
  const [archiving, setArchiving] = useState(false);
  const [reason, setReason] = useState("");
  const r = RESULT[l.result];
  const diff = ctrDiff(l);

  const edits = useQuery({
    queryKey: ["learning-edits", l.id, l.sentenceEditedAt],
    queryFn: async () => {
      const res = await fetch(`/api/learnings/${encodeURIComponent(l.id)}/edits`);
      if (!res.ok) throw new Error("고친 이력을 불러오지 못했어요.");
      return ((await res.json()) as { items: SentenceEdit[] }).items;
    },
  });

  return (
    <aside aria-label="배운 것 상세" className="w-full lg:w-[400px] shrink-0">
      <Card className="p-5 flex flex-col gap-4 lg:sticky lg:top-6">
        <div className="flex items-center gap-2">
          <Chip variant={r.variant}>{r.label}</Chip>
          <Chip variant="neutral">{l.axis === "primary_text" ? "본문" : "헤드라인"}</Chip>
          <Button className="ml-auto" variant="ghost" type="button" onClick={onClose}>닫기</Button>
        </div>

        {l.hypothesis && <Row label="가설">{l.hypothesis}</Row>}

        <div className="flex gap-2">
          <Creative title="기준 소재" headline={l.championHeadline} text={l.championText} image={l.championImage} ctr={l.ctrA} impressions={l.impressionsA} clicks={l.clicksA} />
          <Creative title="도전 소재" headline={l.challengerHeadline} text={l.challengerText} image={l.challengerImage} ctr={l.ctrB} impressions={l.impressionsB} clicks={l.clicksB} />
        </div>

        <div className="flex flex-col gap-1.5">
          <Row label="차이">{diff == null ? "—" : `클릭률 ${diff}%p`}</Row>
          <Row label="신뢰도">{l.confidence == null ? "—" : `${Math.round(l.confidence * 100)}%`}</Row>
          <Row label="기간">{date(l.startedAt)} ~ {date(l.createdAt)}</Row>
          <Row label="쓴 금액">{l.spend == null ? "—" : `${Math.round(l.spend).toLocaleString("ko-KR")}원`}</Row>
          <Row label="만든 AI">기본 AI</Row>
          <Row label="쓰인 횟수">{l.usedCount ?? 0}번</Row>
          {l.status === "archived" && l.archiveReason && <Row label="보관 이유">{l.archiveReason}</Row>}
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="m-0 font-bold text-[13px] text-[var(--w-fg-strong)]">AI 문장</h3>
          {editing ? (
            <>
              <label htmlFor={`s-${l.id}`} className="sr-only">문장 (200자 이하)</label>
              <textarea id={`s-${l.id}`} value={text} maxLength={200} rows={3} onChange={(e) => setText(e.target.value)} className={INPUT} />
              <div className="flex justify-end gap-2">
                <Button variant="secondary" type="button" onClick={() => { setText(l.sentence ?? ""); setEditing(false); }}>취소</Button>
                <Button variant="primary" type="button" disabled={!text.trim()} onClick={() => { onSave(text.trim()); setEditing(false); }}>저장하기</Button>
              </div>
            </>
          ) : (
            <>
              <p className="m-0 font-medium text-[14px] leading-[1.6] text-[var(--w-fg-strong)]">{l.sentence}</p>
              <Button className="self-end" variant="secondary" type="button" onClick={() => { setText(l.sentence ?? ""); setEditing(true); }}>문장 고치기</Button>
            </>
          )}
        </div>

        {(edits.data?.length ?? 0) > 0 && (
          <div className="flex flex-col gap-1.5">
            <h3 className="m-0 font-bold text-[13px] text-[var(--w-fg-strong)]">고친 이력</h3>
            {edits.data!.map((e) => (
              <div key={e.id} className="font-medium text-[12px] text-[var(--w-fg-neutral)]">
                {e.editedBy} {when(e.editedAt)}
                <div className="text-[var(--w-fg-strong)]">{e.before} → {e.after}</div>
              </div>
            ))}
          </div>
        )}

        {others.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <h3 className="m-0 font-bold text-[13px] text-[var(--w-fg-strong)]">같은 요소의 다른 기록</h3>
            {others.map((o) => (
              <button key={o.id} type="button" onClick={() => onOpenOther(o.id)} className="text-left rounded-lg border border-[var(--w-line-normal)] p-2.5 flex flex-col gap-1 cursor-pointer">
                <span className="flex items-center gap-2">
                  <Chip variant={RESULT[o.result].variant}>{RESULT[o.result].label}</Chip>
                  <span className="font-medium text-[12px] text-[var(--w-fg-neutral)]">{date(o.createdAt)}</span>
                </span>
                <span className="font-medium text-[13px] text-[var(--w-fg-strong)] line-clamp-2">{o.sentence}</span>
              </button>
            ))}
          </div>
        )}

        {archiving ? (
          <div className="flex flex-col gap-2">
            <label htmlFor={`a-${l.id}`} className="font-semibold text-[13px] text-[var(--w-fg-strong)]">보관하는 이유</label>
            <input id={`a-${l.id}`} value={reason} onChange={(e) => setReason(e.target.value)} className={INPUT} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={() => setArchiving(false)}>취소</Button>
              <Button variant="primary" type="button" disabled={!reason.trim()} onClick={() => { onArchive(reason.trim()); setArchiving(false); }}>보관하기</Button>
            </div>
          </div>
        ) : (
          canDecide && (
            <div className="flex justify-end gap-2">
              {l.status !== "archived" && <Button variant="secondary" type="button" onClick={() => setArchiving(true)}>보관하기</Button>}
              {l.status !== "confirmed" && (
                <Button variant="primary" type="button" onClick={onConfirm}>{l.status === "archived" ? "다시 확정하기" : "확정하기"}</Button>
              )}
            </div>
          )
        )}
      </Card>
    </aside>
  );
}
