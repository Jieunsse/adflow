"use client";

import { useState, useRef, useEffect, useId, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import Icon, { type IconName } from "./Icon";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  id?: string;
  "aria-label"?: string;
  disabled?: boolean;
  /** sm = 필터 줄·표 안처럼 좁은 자리 */
  size?: "md" | "sm";
  icon?: IconName;
}

const MENU_MAX = 320;

export function Select({
  value,
  onChange,
  options,
  placeholder = "선택해주세요",
  id,
  "aria-label": ariaLabel,
  disabled = false,
  size = "md",
  icon,
}: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    minWidth: number;
    maxHeight: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const sm = size === "sm";

  useEffect(() => {
    if (!open) return;
    const reposition = () => {
      const r = triggerRef.current?.getBoundingClientRect();
      if (!r) return;
      const below = window.innerHeight - r.bottom - 12;
      const above = r.top - 12;
      // 사이드바 아래쪽처럼 밑에 자리가 없으면 위로 연다
      const up = below < 200 && above > below;
      setPos({
        left: r.left,
        minWidth: r.width,
        maxHeight: Math.min(MENU_MAX, up ? above : below),
        ...(up
          ? { bottom: window.innerHeight - r.top + 6 }
          : { top: r.bottom + 6 }),
      });
    };
    reposition();
    function onDown(e: MouseEvent) {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || menuRef.current?.contains(t))
        return;
      setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", reposition, true);
    window.addEventListener("resize", reposition);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", reposition, true);
      window.removeEventListener("resize", reposition);
    };
  }, [open]);

  useEffect(() => {
    if (open && active >= 0)
      menuRef.current
        ?.querySelector(`[data-index="${active}"]`)
        ?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = options[selectedIndex];

  const openMenu = () => {
    setActive(selectedIndex >= 0 ? selectedIndex : options.findIndex((o) => !o.disabled));
    setOpen(true);
  };

  const pick = (o: SelectOption) => {
    if (o.disabled) return;
    if (o.value !== value) onChange(o.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const step = (dir: 1 | -1) => {
    for (let i = active + dir; i >= 0 && i < options.length; i += dir) {
      if (!options[i].disabled) return setActive(i);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); step(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); step(-1); }
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (options[active]) pick(options[active]);
    } else if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
    else if (e.key === "Tab") setOpen(false);
  };

  return (
    <div style={{ position: "relative", minWidth: 0 }}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: sm ? 6 : 8,
          background: "var(--w-bg-elevated)",
          border: `1px solid ${open ? "var(--w-primary-normal)" : "var(--w-line-normal)"}`,
          boxShadow: open ? "0 0 0 4px var(--w-focus-ring)" : "none",
          borderRadius: sm ? 8 : 12,
          padding: sm ? "7px 10px" : "12px 14px",
          font: `500 ${sm ? 13 : 14}px/1.5 var(--w-font-sans)`,
          letterSpacing: "0.004em",
          color: selected ? "var(--w-fg-strong)" : "var(--w-fg-alternative)",
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.5 : 1,
          textAlign: "left",
          transition: "border-color 120ms ease, box-shadow 120ms ease",
        }}
      >
        {icon && (
          <Icon name={icon} size={14} style={{ color: "var(--w-fg-neutral)", flexShrink: 0 }} />
        )}
        <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {selected ? selected.label : placeholder}
        </span>
        <Icon
          name="chev-down"
          size={sm ? 14 : 16}
          style={{
            color: "var(--w-fg-alternative)",
            flexShrink: 0,
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 200ms ease",
          }}
        />
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            id={listId}
            role="listbox"
            aria-label={ariaLabel}
            className="adflow"
            style={{
              position: "fixed",
              top: pos.top,
              bottom: pos.bottom,
              left: pos.left,
              minWidth: pos.minWidth,
              maxHeight: pos.maxHeight,
              // .adflow 에 걸린 최소 높이를 끈다
              minHeight: 0,
              overflowY: "auto",
              zIndex: 1000,
              background: "var(--w-bg-elevated)",
              border: "1px solid var(--w-line-normal)",
              borderRadius: 12,
              boxShadow: "var(--w-shadow-emphasize)",
              padding: 4,
              display: "flex",
              flexDirection: "column",
            }}
          >
            {options.map((o, i) => {
              const isSelected = o.value === value;
              const disabled = !!o.disabled;
              return (
                <div
                  key={o.value}
                  id={`${listId}-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={disabled || undefined}
                  // 버튼 포커스를 뺏지 않게 해서 키보드 조작이 끊기지 않게 한다
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => !disabled && setActive(i)}
                  onClick={() => pick(o)}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: sm ? "8px 10px" : "10px 12px",
                    borderRadius: 8,
                    background: isSelected
                      ? "var(--w-primary-soft)"
                      : i === active
                        ? "var(--w-bg-neutral)"
                        : "transparent",
                    color: disabled
                      ? "var(--w-fg-alternative)"
                      : isSelected
                        ? "var(--w-primary-press)"
                        : "var(--w-fg-normal)",
                    font: `500 ${sm ? 13 : 14}px/1.4 var(--w-font-sans)`,
                    cursor: disabled ? "not-allowed" : "pointer",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                >
                  <span>{o.label}</span>
                  {isSelected && (
                    <Icon
                      name="check"
                      size={14}
                      style={{
                        color: "var(--w-primary-normal)",
                        flexShrink: 0,
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}
