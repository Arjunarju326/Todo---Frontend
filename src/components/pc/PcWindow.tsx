"use client";

import React, { useEffect, useRef, useState } from "react";
import { Bell, MoreHorizontal, Search } from "lucide-react";
import { AppTile } from "./PcIcons";
import { APP_LABEL, type AppId } from "./pcShared";

export type Frame = { x: number; y: number; w: number; h: number };

type Props = {
  app: AppId;
  frame: Frame;
  z: number;
  focused: boolean;
  maximized: boolean;
  query: string;
  onQuery: (q: string) => void;
  onFocus: () => void;
  onClose: () => void;
  onMinimize: () => void;
  onZoom: () => void;
  onFrame: (frame: Frame) => void;
  onArrange?: () => void;
  chromeToken?: number;
  bellCount?: number;
  children: React.ReactNode;
};

export default function PcWindow({
  app,
  frame,
  z,
  focused,
  maximized,
  query,
  onQuery,
  onFocus,
  onClose,
  onMinimize,
  onZoom,
  onFrame,
  onArrange,
  chromeToken = 0,
  bellCount = 0,
  children,
}: Props) {
  const [searchOn, setSearchOn] = useState(false);
  const [moreOn, setMoreOn] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!chromeToken) return;
    sectionRef.current?.focus();
  }, [chromeToken]);

  useEffect(() => {
    if (!moreOn) return;
    const timer = window.setTimeout(() => {
      sectionRef.current?.querySelector<HTMLButtonElement>('[role="menu"] [role="menuitem"]')?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [moreOn]);

  const startDrag = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-ctl]")) return;
    onFocus();
    if (maximized) return;
    const origin = { x: e.clientX, y: e.clientY, fx: frame.x, fy: frame.y };
    const move = (ev: PointerEvent) => {
      onFrame({
        ...frame,
        x: origin.fx + (ev.clientX - origin.x),
        y: Math.max(32, origin.fy + (ev.clientY - origin.y)),
      });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const startResize = (e: React.PointerEvent) => {
    e.stopPropagation();
    onFocus();
    if (maximized) return;
    const origin = { x: e.clientX, y: e.clientY, w: frame.w, h: frame.h };
    const move = (ev: PointerEvent) => {
      onFrame({
        ...frame,
        w: Math.max(420, origin.w + (ev.clientX - origin.x)),
        h: Math.max(320, origin.h + (ev.clientY - origin.y)),
      });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <section
      ref={sectionRef}
      className="pc-window absolute flex flex-col overflow-hidden"
      style={{
        left: frame.x,
        top: frame.y,
        width: frame.w,
        height: frame.h,
        zIndex: z,
        borderRadius: 16,
      }}
      tabIndex={-1}
      data-active={focused ? "true" : "false"}
      data-window={app}
      onPointerDown={(event) => {
        onFocus();
        const target = event.target as HTMLElement;
        if (!target.closest('[role="menu"]') && !target.closest("[aria-haspopup]")) setMoreOn(false);
      }}
      aria-label={`${APP_LABEL[app]} window`}
    >
      <header
        className="h-11 shrink-0 flex items-center px-3 bg-white/95 border-b border-black/[0.06] cursor-grab active:cursor-grabbing"
        onPointerDown={startDrag}
      >
        <div className="flex items-center gap-0.5 w-[122px]" data-ctl>
          <button type="button" aria-label={`Close ${APP_LABEL[app]}`} className="w-6 h-6 inline-flex items-center justify-center" onClick={onClose}>
            <span className="pc-light pc-light-r" />
          </button>
          <button type="button" aria-label={`Minimize ${APP_LABEL[app]}`} className="w-6 h-6 inline-flex items-center justify-center" onClick={onMinimize}>
            <span className="pc-light pc-light-y" />
          </button>
          <button type="button" aria-label={`Zoom ${APP_LABEL[app]}`} className="w-6 h-6 inline-flex items-center justify-center" onClick={onZoom}>
            <span className="pc-light pc-light-g" />
          </button>
        </div>
        <div className="flex-1 flex items-center justify-center gap-2 min-w-0 pointer-events-none">
          <AppTile id={app} size={18} />
          <span className="text-[13px] font-semibold text-[#1c1c1e] truncate">
            {APP_LABEL[app]}
          </span>
        </div>
        <div className="flex items-center justify-end gap-1 w-[120px]" data-ctl>
          {searchOn ? (
            <input
              autoFocus
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              onBlur={() => {
                if (!query) setSearchOn(false);
              }}
              placeholder="Search"
              className="h-7 w-[108px] px-2 rounded-md bg-[#f3f3f1] text-[12px] outline-none select-text"
            />
          ) : (
            <>
              <button
                type="button"
                aria-label="Search"
                className="w-7 h-7 rounded-md text-[#6e6e73] hover:bg-black/[0.05] inline-flex items-center justify-center"
                onClick={() => setSearchOn(true)}
              >
                <Search className="w-3.5 h-3.5" />
              </button>
              <span className="relative">
                <span className="w-7 h-7 rounded-md text-[#6e6e73] inline-flex items-center justify-center">
                  <Bell className="w-3.5 h-3.5" />
                </span>
                {bellCount > 0 && (
                  <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#e15b64]" />
                )}
              </span>
              <span className="relative">
                <button
                  ref={moreRef}
                  type="button"
                  aria-label={`Window menu for ${APP_LABEL[app]}`}
                  aria-haspopup="menu"
                  aria-expanded={moreOn}
                  className="w-7 h-7 rounded-md text-[#6e6e73] hover:bg-black/[0.05] inline-flex items-center justify-center"
                  onClick={() => setMoreOn((v) => !v)}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setMoreOn(true);
                    } else if (event.key === "Escape") {
                      event.preventDefault();
                      setMoreOn(false);
                    }
                  }}
                >
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </button>
                {moreOn && (
                  <div
                    role="menu"
                    aria-label={`${APP_LABEL[app]} window`}
                    className="absolute right-0 top-8 w-44 rounded-xl bg-white text-[#1c1c1e] shadow-lg border border-black/5 py-1 text-[12px] z-10"
                    onKeyDown={(event) => {
                      const items = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]');
                      const list = Array.from(items);
                      const index = list.indexOf(document.activeElement as HTMLButtonElement);
                      if (event.key === "Escape") {
                        event.preventDefault();
                        setMoreOn(false);
                        moreRef.current?.focus();
                      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                        event.preventDefault();
                        const next = event.key === "ArrowDown" ? (index + 1) % list.length : (index - 1 + list.length) % list.length;
                        list[next]?.focus();
                      }
                    }}
                  >
                    {(
                      [
                        ["Minimize", onMinimize],
                        ["Zoom", onZoom],
                        ["Move and resize", () => onArrange?.()],
                        ["Close", onClose],
                      ] as Array<[string, () => void]>
                    ).map(([label, run]) => (
                      <button
                        key={label}
                        type="button"
                        role="menuitem"
                        className={`w-full text-left px-3 py-1.5 hover:bg-[#f4f4f2] ${label === "Close" ? "text-[#b4233a]" : ""}`}
                        onClick={() => {
                          setMoreOn(false);
                          run();
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </span>
            </>
          )}
        </div>
      </header>
      <div className="flex-1 min-h-0 select-text bg-[#f7f7f5]">{children}</div>
      <button
        type="button"
        aria-label={`Resize ${APP_LABEL[app]}. Enter opens move and resize.`}
        data-ctl
        onPointerDown={startResize}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          onArrange?.();
        }}
        className="absolute right-0 bottom-0 w-4 h-4 cursor-nwse-resize"
      />
    </section>
  );
}
