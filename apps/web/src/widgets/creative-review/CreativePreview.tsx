"use client";

// 소재 미리보기 한 장 (기능 2-1). 비율은 1:1 과 4:5 중 고른다. 바꾸는 요소는 색으로 강조하고,
// 브랜드 규칙을 어긴 글자에는 밑줄을 긋는다.

import { cn } from "@shared/lib/cn";
import type { TourVariant } from "@entities/ab-test/tournament/engine";
import type { ChangeElement } from "@entities/ab-test/tournament/engine";
import { underlineSegments, type RuleViolation } from "@entities/ab-test/tournament/creative-api";

export type PreviewRatio = "1:1" | "4:5";

const MARK = "ring-2 ring-[var(--w-primary-normal)] rounded-lg bg-[var(--w-primary-soft)]";

function Text({ text, violations, field }: { text: string; violations?: RuleViolation[]; field: RuleViolation["field"] }) {
  return (
    <>
      {underlineSegments(text, violations ?? [], field).map((s, i) =>
        s.bad ? (
          <span key={i} className="underline decoration-wavy decoration-[var(--w-status-negative)] underline-offset-4">{s.text}</span>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </>
  );
}

export function CreativePreview({ title, tag, variant, ratio, changed, violations }: {
  title: string;
  tag?: string;
  variant: TourVariant;
  ratio: PreviewRatio;
  changed?: ChangeElement;
  violations?: RuleViolation[];
}) {
  return (
    <div className="flex flex-col gap-2 min-w-0">
      <div className="flex items-center gap-2">
        <span className="font-bold text-[13px] text-[var(--w-fg-strong)]">{title}</span>
        {tag && <span className="w-caption text-[var(--w-fg-neutral)]">{tag}</span>}
      </div>
      <div className="rounded-xl border border-[var(--w-line-normal)] bg-[var(--w-bg-elevated)] overflow-hidden">
        <div
          className={cn("w-full bg-[var(--w-bg-alternative)] grid place-items-center overflow-hidden", changed === "image" && "ring-2 ring-inset ring-[var(--w-primary-normal)]")}
          style={{ aspectRatio: ratio === "1:1" ? "1 / 1" : "4 / 5" }}
        >
          {variant.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={variant.imageUrl} alt={`${title} 이미지`} className="w-full h-full object-cover" />
          ) : (
            <span className="w-caption text-[var(--w-fg-alternative)]">이미지 없음</span>
          )}
        </div>
        <div className="flex flex-col gap-2 p-3">
          <div className={cn("font-bold text-[14px] leading-[1.4] text-[var(--w-fg-strong)] px-1", changed === "headline" && MARK)}>
            <Text text={variant.headline} violations={violations} field="headline" />
          </div>
          <p className={cn("m-0 font-medium text-[13px] leading-[1.6] text-[var(--w-fg-strong)] whitespace-pre-wrap px-1", changed === "primary_text" && MARK)}>
            <Text text={variant.primaryText} violations={violations} field="primary_text" />
          </p>
        </div>
      </div>
    </div>
  );
}
