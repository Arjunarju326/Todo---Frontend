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
  exitMotion?: "min" | "close" | null;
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
  exitMotion = null,
  children,
}: Props) {
  const [searchOn, setSearchOn] = useState(false);
  const [moreOn, setMoreOn] = useState(false);
  const [menuShown, setMenuShown] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [live, setLive] = useState(false);
  const [genie, setGenie] = useState<{ dx: number; dy: number } | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const activePhase = exitMotion === "close" ? "closing" : exitMotion === "min" ? "minimizing" : "idle";

  useEffect(() => {
    if (exitMotion !== "min") {
      setGenie(null);
      return;
    }
    const win = sectionRef.current?.getBoundingClientRect();
    const dock = document.querySelector<HTMLElement>(`[data-dock-id="${app}"]`)?.getBoundingClientRect();
    if (win && dock) {
      setGenie({
        dx: dock.left + dock.width / 2 - (win.left + win.width / 2),
        dy: dock.top + dock.height / 2 - (win.top + win.height / 2),
      });
    } else if (win) {
      setGenie({ dx: 0, dy: Math.max(120, window.innerHeight - (win.top + win.height / 2)) });
    }
  }, [exitMotion, app]);

  useEffect(() => {
    if (!chromeToken) return;
    sectionRef.current?.focus();
  }, [chromeToken]);

  useEffect(() => {
    if (moreOn) {
      setMenuShown(true);
      const frameId = requestAnimationFrame(() => setMenuOpen(true));
      const timer = window.setTimeout(() => {
        sectionRef.current?.querySelector<HTMLButtonElement>('[role="menu"] [role="menuitem"]')?.focus();
      }, 0);
      return () => {
        cancelAnimationFrame(frameId);
        window.clearTimeout(timer);
      };
    }
    setMenuOpen(false);
    const timer = window.setTimeout(() => setMenuShown(false), 160);
    return () => window.clearTimeout(timer);
  }, [moreOn]);

  const clampFrame = (next: Frame): Frame => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const minW = Math.min(420, Math.max(280, vw - 24));
    const minH = Math.min(320, Math.max(220, vh - 80));
    let { x, y, w, h } = next;
    w = Math.max(minW, Math.min(w, vw - 16));
    h = Math.max(minH, Math.min(h, vh - 48));
    x = Math.min(Math.max(8, x), Math.max(8, vw - w - 8));
    y = Math.min(Math.max(32, y), Math.max(32, vh - h - 12));
    return { x, y, w, h };
  };

  const trackPointer = (move: (ev: PointerEvent) => void) => {
    setLive(true);
    const up = () => {
      setLive(false);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const startDrag = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-ctl]")) return;
    onFocus();
    if (maximized || activePhase !== "idle") return;
    const origin = { x: e.clientX, y: e.clientY, fx: frame.x, fy: frame.y, w: frame.w, h: frame.h };
    trackPointer((ev) => {
      onFrame(
        clampFrame({
          x: origin.fx + (ev.clientX - origin.x),
          y: origin.fy + (ev.clientY - origin.y),
          w: origin.w,
          h: origin.h,
        })
      );
    });
  };

  const startResize = (edge: string) => (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    onFocus();
    if (maximized || activePhase !== "idle") return;
    const origin = { x: e.clientX, y: e.clientY, fx: frame.x, fy: frame.y, w: frame.w, h: frame.h };
    trackPointer((ev) => {
      const dx = ev.clientX - origin.x;
      const dy = ev.clientY - origin.y;
      let { fx: x, fy: y, w, h } = origin;
      if (edge.includes("e")) w = origin.w + dx;
      if (edge.includes("s")) h = origin.h + dy;
      if (edge.includes("w")) {
        w = origin.w - dx;
        x = origin.fx + dx;
      }
      if (edge.includes("n")) {
        h = origin.h - dy;
        y = origin.fy + dy;
      }
      onFrame(clampFrame({ x, y, w, h }));
    });
  };

  const runMenuItem = (run: () => void) => {
    setMoreOn(false);
    window.setTimeout(run, 140);
  };

  const phaseClass =
    activePhase === "closing"
      ? "pc-closing"
      : activePhase === "minimizing" && genie
        ? "pc-min"
        : live
          ? "pc-live"
          : "pc-smooth";

  return (
    <section
      ref={sectionRef}
      className={`pc-window absolute flex flex-col overflow-hidden ${phaseClass}`}
      style={{
        left: frame.x,
        top: frame.y,
        width: frame.w,
        height: frame.h,
        zIndex: z,
        borderRadius: 16,
        ...(genie && activePhase === "minimizing"
          ? ({ ["--dx" as string]: `${genie.dx}px`, ["--dy" as string]: `${genie.dy}px` } as React.CSSProperties)
          : null),
      }}
      tabIndex={-1}
      data-active={focused ? "true" : "false"}
      data-window={app}
      onPointerDown={(event) => {
        if (activePhase !== "idle") return;
        onFocus();
        const target = event.target as HTMLElement;
        if (!target.closest('[role="menu"]') && !target.closest("[aria-haspopup]")) setMoreOn(false);
      }}
      aria-label={`${APP_LABEL[app]} window`}
    >
      <header
        className="h-11 shrink-0 flex items-center px-3 bg-white/95 border-b border-black/[0.06] cursor-grab active:cursor-grabbing"
        onPointerDown={startDrag}
        onDoubleClick={(event) => {
          if ((event.target as HTMLElement).closest("[data-ctl]")) return;
          onZoom();
        }}
      >
        <div className="pc-lights flex items-center gap-0.5 w-[122px]" data-ctl>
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
                {menuShown && (
                  <div
                    role="menu"
                    aria-label={`${APP_LABEL[app]} window`}
                    className={`pc-menu-panel absolute right-0 top-8 w-44 z-10 ${menuOpen ? "open" : ""}`}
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
                        className={`pc-mi ${label === "Close" ? "text-[#b4233a]" : ""}`}
                        onClick={(event) => {
                          event.currentTarget.classList.add("blink");
                          runMenuItem(run);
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
      {(
        [
          ["n", "top-0 left-3 right-3 h-2 cursor-ns-resize"],
          ["s", "bottom-0 left-3 right-3 h-2 cursor-ns-resize"],
          ["e", "top-3 bottom-3 right-0 w-2 cursor-ew-resize"],
          ["w", "top-3 bottom-3 left-0 w-2 cursor-ew-resize"],
          ["ne", "top-0 right-0 w-3 h-3 cursor-nesw-resize"],
          ["nw", "top-0 left-0 w-3 h-3 cursor-nwse-resize"],
          ["se", "bottom-0 right-0 w-4 h-4 cursor-nwse-resize"],
          ["sw", "bottom-0 left-0 w-3 h-3 cursor-nesw-resize"],
        ] as Array<[string, string]>
      ).map(([edge, place]) => (
        <button
          key={edge}
          type="button"
          aria-label={edge === "se" ? `Resize ${APP_LABEL[app]}. Enter opens move and resize.` : undefined}
          tabIndex={edge === "se" ? 0 : -1}
          data-ctl
          onPointerDown={startResize(edge)}
          onKeyDown={(event) => {
            if (edge !== "se") return;
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            onArrange?.();
          }}
          className={`absolute ${place} bg-transparent ${edge === "se" ? "pc-grip" : ""}`}
        />
      ))}
    </section>
  );
}
