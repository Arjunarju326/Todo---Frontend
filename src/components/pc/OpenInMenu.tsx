"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type OpenInAction = {
  id: string;
  label: string;
  run: () => void;
};

export function OpenInMenu({
  actions,
  children,
  className = "",
  ariaLabel = "Open in",
}: {
  actions: OpenInAction[];
  children?: React.ReactNode;
  className?: string;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState<{ top: number; left: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const show = () => {
    const el = trigger.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = 196;
    const menuHeight = actions.length * 36 + 8;
    const left = Math.min(window.innerWidth - width - 8, Math.max(8, rect.right - width));
    const below = rect.bottom + 6;
    const top = below + menuHeight > window.innerHeight ? Math.max(8, rect.top - menuHeight - 6) : below;
    setBox({ top, left });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const items = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]');
      if (!items?.length) return;
      event.preventDefault();
      const list = Array.from(items);
      const current = list.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === "ArrowDown" ? (current + 1) % list.length : (current - 1 + list.length) % list.length;
      list[next]?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || trigger.current?.contains(target)) return;
      setOpen(false);
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer);
    const focusTimer = window.setTimeout(() => {
      menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    }, 0);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer);
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  return (
    <div
      className={className}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        show();
      }}
    >
      {children}
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={ariaLabel}
        onClick={(event) => {
          event.stopPropagation();
          if (open) setOpen(false);
          else show();
        }}
        className="shrink-0 h-7 px-2 rounded-lg text-[11px] font-semibold text-[#1f6b45] hover:bg-[#e7f4ec]"
      >
        Open in…
      </button>
      {open &&
        box &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label="Open in"
            style={{ top: box.top, left: box.left }}
            className="fixed z-[100] w-[196px] rounded-xl border border-black/[0.08] bg-white p-1 shadow-lg"
          >
            {actions.map((action) => (
              <button
                key={action.id}
                type="button"
                role="menuitem"
                className="h-8 w-full rounded-lg px-2.5 text-left text-[13px] font-medium text-[#1c1c1e] hover:bg-[#e7f4ec]"
                onClick={(event) => {
                  event.stopPropagation();
                  setOpen(false);
                  action.run();
                }}
              >
                {action.label}
              </button>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}
