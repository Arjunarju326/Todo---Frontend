"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Bell, MoreHorizontal, Search } from "lucide-react";
import { AppTile } from "./PcIcons";
import { APP_LABEL, type AppId } from "./pcShared";

export type Frame = { x: number; y: number; w: number; h: number };

const MENUBAR_H = 30;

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
  onRestoreDrag?: (frame: Frame) => void;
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
  onRestoreDrag,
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
  const activeInteractionRef = useRef<(() => void) | null>(null);
  const activePhase = exitMotion === "close" ? "closing" : exitMotion === "min" ? "minimizing" : "idle";

  useEffect(() => {
    return () => {
      activeInteractionRef.current?.();
      document.body.classList.remove("pc-is-dragging");
    };
  }, []);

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

  const clampFrame = useCallback((next: Frame): Frame => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const minW = Math.min(420, Math.max(280, vw - 24));
    const minH = Math.min(320, Math.max(220, vh - 80));
    let { x, y, w, h } = next;
    w = Math.max(minW, Math.min(w, vw - 16));
    h = Math.max(minH, Math.min(h, vh - MENUBAR_H - 12));
    // Keep at least 110px of titlebar reachable horizontally and never lose titlebar above menu bar or off bottom
    x = Math.min(Math.max(8 - (w - 110), x), vw - 110);
    x = Math.max(8, Math.min(x, Math.max(8, vw - w - 8)));
    y = Math.min(Math.max(MENUBAR_H, y), Math.max(MENUBAR_H, vh - 72));
    return { x, y, w, h };
  }, []);

  const startPointerSession = useCallback(
    (
      e: React.PointerEvent,
      opts: {
        threshold?: number;
        onStart?: (ev: PointerEvent) => void;
        onMove: (dx: number, dy: number, ev: PointerEvent) => void;
        onEnd?: (cancelled: boolean, moved: boolean, ev?: PointerEvent) => void;
      }
    ) => {
      if (e.button !== 0) return;
      const el = e.currentTarget as HTMLElement;
      const pointerId = e.pointerId;
      const startX = e.clientX;
      const startY = e.clientY;
      const threshold = opts.threshold ?? 0;
      let started = threshold === 0;
      let raf = 0;
      let lastEv: PointerEvent | null = null;
      let finished = false;

      activeInteractionRef.current?.();

      try {
        el.setPointerCapture(pointerId);
      } catch {
        /* ignore if synthetic event lacks active pointer */
      }

      if (started) {
        setLive(true);
        document.body.classList.add("pc-is-dragging");
      }

      const cleanup = (cancelled: boolean, ev?: PointerEvent) => {
        if (finished) return;
        finished = true;
        if (raf) cancelAnimationFrame(raf);
        el.removeEventListener("pointermove", onMove);
        el.removeEventListener("pointerup", onUp);
        el.removeEventListener("pointercancel", onCancel);
        el.removeEventListener("lostpointercapture", onCancel);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("blur", onBlur);
        window.removeEventListener("keydown", onKey, true);
        document.body.classList.remove("pc-is-dragging");
        try {
          if (el.hasPointerCapture?.(pointerId)) el.releasePointerCapture(pointerId);
        } catch {
          /* ignore */
        }
        activeInteractionRef.current = null;
        setLive(false);
        opts.onEnd?.(cancelled, started, ev);
      };

      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId || finished) return;
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!started && Math.hypot(dx, dy) < threshold) return;
        if (!started) {
          started = true;
          setLive(true);
          document.body.classList.add("pc-is-dragging");
          opts.onStart?.(ev);
        }
        lastEv = ev;
        if (!raf) {
          raf = requestAnimationFrame(() => {
            raf = 0;
            if (!lastEv || finished) return;
            opts.onMove(lastEv.clientX - startX, lastEv.clientY - startY, lastEv);
          });
        }
      };

      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        cleanup(false, ev);
      };

      const onCancel = (ev: Event) => {
        if (ev instanceof PointerEvent && ev.pointerId !== pointerId) return;
        cleanup(true);
      };

      const onBlur = () => cleanup(true);

      const onKey = (ev: KeyboardEvent) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          cleanup(true);
        }
      };

      activeInteractionRef.current = () => cleanup(true);
      el.addEventListener("pointermove", onMove);
      el.addEventListener("pointerup", onUp);
      el.addEventListener("pointercancel", onCancel);
      el.addEventListener("lostpointercapture", onCancel);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("blur", onBlur);
      window.addEventListener("keydown", onKey, true);
    },
    []
  );

  const startDrag = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("[data-ctl]")) return;
    onFocus();
    if (activePhase !== "idle") return;

    const origin = { ...frame };
    let restoredOrigin: Frame | null = null;
    let lastPos = { x: frame.x, y: frame.y };

    startPointerSession(e, {
      threshold: 3,
      onStart: (ev) => {
        if (maximized) {
          const vw = window.innerWidth;
          const nextW = Math.min(760, Math.max(460, Math.round(vw * 0.62)));
          const nextH = Math.min(580, Math.max(360, window.innerHeight - 140));
          const ratio = Math.max(0.15, Math.min(0.85, (ev.clientX - origin.x) / Math.max(1, origin.w)));
          const restored = clampFrame({
            x: Math.round(ev.clientX - nextW * ratio),
            y: MENUBAR_H + 4,
            w: nextW,
            h: nextH,
          });
          restoredOrigin = restored;
          lastPos = { x: restored.x, y: restored.y };
          onRestoreDrag?.(restored);
        }
      },
      onMove: (dx, dy) => {
        const base = restoredOrigin || origin;
        const clamped = clampFrame({
          x: base.x + dx,
          y: base.y + dy,
          w: base.w,
          h: base.h,
        });
        lastPos = { x: clamped.x, y: clamped.y };
        if (sectionRef.current) {
          sectionRef.current.style.transform = `translate3d(${clamped.x - base.x}px, ${clamped.y - base.y}px, 0)`;
        }
      },
      onEnd: (cancelled, moved) => {
        if (sectionRef.current) sectionRef.current.style.transform = "";
        if (!moved) return;
        const base = restoredOrigin || origin;
        if (cancelled) {
          onFrame(origin);
          return;
        }
        onFrame({ ...base, x: lastPos.x, y: lastPos.y });
      },
    });
  };

  const startResize = (edge: string) => (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (e.button !== 0) return;
    onFocus();
    if (maximized || activePhase !== "idle") return;

    const origin = { ...frame };
    let pendingFrame = { ...origin };

    startPointerSession(e, {
      threshold: 0,
      onMove: (dx, dy) => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const minW = Math.min(420, Math.max(280, vw - 24));
        const minH = Math.min(320, Math.max(220, vh - 80));
        let { x, y, w, h } = origin;

        if (edge.includes("e")) {
          w = Math.max(minW, Math.min(vw - 8 - origin.x, origin.w + dx));
        }
        if (edge.includes("s")) {
          h = Math.max(minH, Math.min(vh - 12 - origin.y, origin.h + dy));
        }
        if (edge.includes("w")) {
          const maxW = origin.x + origin.w - 8;
          w = Math.max(minW, Math.min(maxW, origin.w - dx));
          x = origin.x + (origin.w - w);
        }
        if (edge.includes("n")) {
          const maxH = origin.y + origin.h - MENUBAR_H;
          h = Math.max(minH, Math.min(maxH, origin.h - dy));
          y = origin.y + (origin.h - h);
        }
        pendingFrame = { x, y, w, h };
        onFrame(pendingFrame);
      },
      onEnd: (cancelled) => {
        if (cancelled) onFrame(origin);
      },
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

  const radius = maximized ? 10 : 12;

  return (
    <section
      ref={sectionRef}
      className={`pc-window absolute flex flex-col ${phaseClass}`}
      style={{
        left: frame.x,
        top: frame.y,
        width: frame.w,
        height: frame.h,
        zIndex: z,
        borderRadius: radius,
        ...(genie && activePhase === "minimizing"
          ? ({ ["--dx" as string]: `${genie.dx}px`, ["--dy" as string]: `${genie.dy}px` } as React.CSSProperties)
          : null),
      }}
      tabIndex={-1}
      data-active={focused ? "true" : "false"}
      data-window={app}
      onPointerDownCapture={() => {
        if (activePhase !== "idle") return;
        onFocus();
      }}
      onPointerDown={(event) => {
        if (activePhase !== "idle") return;
        const target = event.target as HTMLElement;
        if (!target.closest('[role="menu"]') && !target.closest("[aria-haspopup]")) setMoreOn(false);
      }}
      aria-label={`${APP_LABEL[app]} window`}
    >
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden" style={{ borderRadius: radius }}>
        <header
          className="h-[38px] shrink-0 flex items-center px-3 bg-white/95 border-b border-black/[0.06] cursor-grab active:cursor-grabbing touch-none"
          onPointerDown={startDrag}
          onDoubleClick={(event) => {
            if ((event.target as HTMLElement).closest("[data-ctl]")) return;
            onZoom();
          }}
        >
          <div className="pc-lights flex items-center gap-0.5 w-[122px]" data-ctl>
            <button
              type="button"
              aria-label={`Close ${APP_LABEL[app]}`}
              className="w-6 h-6 inline-flex items-center justify-center"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onClose}
            >
              <span className="pc-light pc-light-r" />
            </button>
            <button
              type="button"
              aria-label={`Minimize ${APP_LABEL[app]}`}
              className="w-6 h-6 inline-flex items-center justify-center"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onMinimize}
            >
              <span className="pc-light pc-light-y" />
            </button>
            <button
              type="button"
              aria-label={`Zoom ${APP_LABEL[app]}`}
              className="w-6 h-6 inline-flex items-center justify-center"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onZoom}
            >
              <span className="pc-light pc-light-g" />
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center gap-2 min-w-0 pointer-events-none">
            <AppTile id={app} size={17} />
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
                  onPointerDown={(e) => e.stopPropagation()}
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
                    onPointerDown={(e) => e.stopPropagation()}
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
                      className={`pc-menu-panel absolute right-0 top-8 w-44 z-20 ${menuOpen ? "open" : ""}`}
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
      </div>

      {!maximized &&
        (
          [
            ["n", "-top-1 left-3 right-3 h-2.5 cursor-ns-resize"],
            ["s", "-bottom-1 left-3 right-3 h-2.5 cursor-ns-resize"],
            ["e", "top-3 bottom-3 -right-1 w-2.5 cursor-ew-resize"],
            ["w", "top-3 bottom-3 -left-1 w-2.5 cursor-ew-resize"],
            ["ne", "-top-1 -right-1 w-3.5 h-3.5 cursor-nesw-resize"],
            ["nw", "-top-1 -left-1 w-3.5 h-3.5 cursor-nwse-resize"],
            ["se", "-bottom-1 -right-1 w-4 h-4 cursor-nwse-resize"],
            ["sw", "-bottom-1 -left-1 w-3.5 h-3.5 cursor-nesw-resize"],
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
            className={`absolute ${place} bg-transparent touch-none ${edge === "se" ? "pc-grip" : ""}`}
          />
        ))}
    </section>
  );
}
