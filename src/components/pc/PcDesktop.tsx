"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { usePcDesktop, WALLPAPERS } from "@/lib/pcDesktop";
import { AppTile } from "./PcIcons";
import PcWindow, { type Frame } from "./PcWindow";
import {
  CalendarApp,
  GrowthApp,
  HabitsApp,
  MoneyApp,
  NivaApp,
  NotesApp,
  ProjectsApp,
  SettingsApp,
  TasksApp,
} from "./PcApps";
import { MapsApp } from "./PcMaps";
import { useWorkspace } from "./useWorkspace";
import PcSearch from "./PcSearch";
import { OpenInMenu } from "./OpenInMenu";
import { LAUNCH_APPS, SHORTCUT_GUIDE, appLaunchLabel, browserShortcut, launchHint, matchDesktopAction } from "./pcKeys";
import type { DeskFocus } from "./pcShared";
import {
  APP_LABEL,
  DESKTOP_APPS,
  DOCK_APPS,
  greetingFor,
  isoDay,
  monthMatrix,
  sameDay,
  type AppId,
} from "./pcShared";

type Win = Frame & {
  id: AppId;
  z: number;
  minimized: boolean;
  maximized: boolean;
  query: string;
  before?: Frame;
};

type ExitMotion = Partial<Record<AppId, "min" | "close">>;

function normalizeZOrder(list: Win[], frontId?: AppId): Win[] {
  const ordered = [...list].sort((a, b) => a.z - b.z);
  if (frontId) {
    const idx = ordered.findIndex((w) => w.id === frontId);
    if (idx >= 0) {
      const [item] = ordered.splice(idx, 1);
      ordered.push(item);
    }
  }
  return ordered.map((w, i) => ({ ...w, z: 10 + i }));
}

function dockSafeHeight() {
  const vh = typeof window === "undefined" ? 800 : window.innerHeight;
  return vh < 740 ? 92 : 104;
}

function preset(id: AppId): Frame {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const top = 38;
  const left = 112;
  const availW = Math.max(480, vw - left - 28);
  const availH = Math.max(340, vh - top - dockSafeHeight());
  const presets: Record<AppId, Frame> = {
    calendar: { x: left, y: top, w: Math.min(860, availW * 0.74), h: Math.min(680, availH) },
    money: { x: left + 40, y: top + 14, w: Math.min(900, Math.max(720, availW * 0.66)), h: Math.min(640, availH) },
    tasks: { x: left, y: top + 6, w: Math.min(960, Math.max(720, availW * 0.72)), h: Math.min(660, availH) },
    projects: { x: left + 48, y: top + 16, w: Math.min(900, Math.max(720, availW * 0.66)), h: Math.min(640, availH) },
    notes: { x: left + 36, y: top + 18, w: Math.min(640, availW * 0.56), h: Math.min(540, availH) },
    habits: { x: left + 56, y: top + 24, w: Math.min(540, availW * 0.48), h: Math.min(500, availH) },
    growth: { x: left + 28, y: top + 16, w: Math.min(640, availW * 0.54), h: Math.min(540, availH) },
    maps: { x: left + 32, y: top + 12, w: Math.min(940, Math.max(700, availW * 0.72)), h: Math.min(640, availH) },
    niva: { x: Math.max(left, (vw - 520) / 2), y: top + 14, w: Math.min(480, availW), h: Math.min(580, availH) },
    settings: { x: Math.max(left, Math.round((vw - 840) / 2)), y: top + 14, w: Math.min(840, availW), h: Math.min(620, availH) },
  };
  const frame = presets[id];
  return {
    ...frame,
    w: Math.min(frame.w, availW),
    h: Math.min(frame.h, availH),
  };
}

function calendarStack(): { calendar: Frame; tasks: Frame } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const top = 46;
  const left = 112;
  const availH = Math.max(360, vh - top - 108);
  const calW = Math.min(780, Math.max(640, vw - left - 340));
  const calH = Math.min(620, availH);
  const calendar = { x: left, y: top + 6, w: calW, h: calH };
  const tasksW = Math.min(560, Math.max(440, Math.round(calW * 0.72)));
  const tasksH = Math.min(430, Math.round(calH * 0.72));
  let tasksX = calendar.x + Math.round(calW * 0.38);
  const peek = 128;
  if (tasksX + tasksW < calendar.x + calendar.w + peek) {
    tasksX = calendar.x + calendar.w + peek - tasksW;
  }
  tasksX = Math.max(left, Math.min(tasksX, vw - tasksW - 20));
  return {
    calendar,
    tasks: { x: tasksX, y: calendar.y + 40, w: tasksW, h: tasksH },
  };
}

function nivaStack(): { host: Frame; niva: Frame } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const top = 46;
  const left = 112;
  const availH = Math.max(360, vh - top - 108);
  const nivaW = 380;
  const gap = 18;
  const hostW = Math.min(740, Math.max(560, vw - left - nivaW - gap - 36));
  const host = { x: left, y: top + 8, w: hostW, h: Math.min(620, availH) };
  let nivaX = host.x + host.w + gap;
  if (nivaX + nivaW > vw - 16) nivaX = vw - nivaW - 16;
  return {
    host,
    niva: { x: nivaX, y: top + 36, w: nivaW, h: Math.min(500, availH - 20) },
  };
}

function nivaDetail(): { host: Frame; niva: Frame } {
  const vw = window.innerWidth;
  const top = 46;
  const left = 112;
  const availH = Math.max(360, window.innerHeight - top - 108);
  const nivaW = Math.min(640, Math.max(500, Math.round((vw - left - 40) * 0.46)));
  const hostW = Math.min(640, Math.max(480, vw - left - nivaW - 18 - 24));
  return {
    host: { x: left, y: top + 8, w: hostW, h: Math.min(640, availH) },
    niva: { x: left + hostW + 18, y: top + 12, w: nivaW, h: Math.min(680, availH) },
  };
}

function zoomed(): Frame {
  return {
    x: 108,
    y: 36,
    w: Math.max(480, window.innerWidth - 128),
    h: Math.max(340, window.innerHeight - 36 - dockSafeHeight()),
  };
}

export default function PcDesktop({ onLogout }: { onLogout: () => void }) {
  const { user } = useAuth();
  const { look } = usePcDesktop();
  const ws = useWorkspace();
  const [windows, setWindows] = useState<Win[]>([]);
  const [viewportH, setViewportH] = useState<number>(() => (typeof window === "undefined" ? 800 : window.innerHeight));
  const exitTimersRef = useRef<Partial<Record<AppId, number>>>({});
  const [menu, setMenu] = useState<string | null>(null);
  const [menuPanel, setMenuPanel] = useState<string | null>(null);
  const [menuOpenClass, setMenuOpenClass] = useState(false);
  const [calPopover, setCalPopover] = useState(false);
  const [calShown, setCalShown] = useState(false);
  const [calOpenClass, setCalOpenClass] = useState(false);
  const [calMonth, setCalMonth] = useState(() => new Date());
  const [calSlide, setCalSlide] = useState<"prev" | "next" | "">("");
  const [widgetsOn, setWidgetsOn] = useState(true);
  const [now, setNow] = useState(() => new Date());
  const [battery, setBattery] = useState<number | null>(null);
  const [widgetMonth, setWidgetMonth] = useState(() => new Date());
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [nivaLarge, setNivaLarge] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [arrangeOpen, setArrangeOpen] = useState(false);
  const [chromeFocus, setChromeFocus] = useState<{ id: AppId; token: number } | null>(null);
  const [dockScales, setDockScales] = useState<number[]>(() => DOCK_APPS.map(() => 1));
  const [dockSettling, setDockSettling] = useState(false);
  const [dockTip, setDockTip] = useState<number | null>(null);
  const [bounceId, setBounceId] = useState<AppId | null>(null);
  const [exitMotion, setExitMotion] = useState<ExitMotion>({});
  const minimizedStack = useRef<AppId[]>([]);
  const helpButtonRef = useRef<HTMLButtonElement>(null);
  const dockRef = useRef<HTMLElement>(null);
  const dockRaf = useRef(0);
  const [focus, setFocus] = useState<DeskFocus | null>(null);
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [noticeLeaving, setNoticeLeaving] = useState(false);
  const noticeHover = useRef(false);
  const notify = useCallback((text: string, ok = true) => {
    setNoticeLeaving(false);
    setNotice({ text, ok });
    requestAnimationFrame(() => setNoticeOpen(true));
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const timers = exitTimersRef.current;
    const onResize = () => {
      setViewportH(window.innerHeight);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setWindows((prev) =>
        prev.map((w) => {
          if (w.maximized) return { ...w, ...zoomed() };
          const maxW = Math.max(320, vw - 16);
          const maxH = Math.max(240, vh - 42);
          const nextW = Math.min(w.w, maxW);
          const nextH = Math.min(w.h, maxH);
          const nextX = Math.max(8, Math.min(w.x, Math.max(8, vw - nextW - 8)));
          const nextY = Math.max(30, Math.min(w.y, Math.max(30, vh - 72)));
          return { ...w, x: nextX, y: nextY, w: nextW, h: nextH };
        })
      );
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      Object.values(timers).forEach((timerId) => {
        if (timerId) window.clearTimeout(timerId);
      });
    };
  }, []);

  useEffect(() => {
    if (!notice || noticeLeaving) return;
    let timer = 0;
    const dismiss = () => {
      if (noticeHover.current) {
        timer = window.setTimeout(dismiss, 400);
        return;
      }
      setNoticeOpen(false);
      setNoticeLeaving(true);
      timer = window.setTimeout(() => {
        setNotice(null);
        setNoticeLeaving(false);
      }, 350);
    };
    timer = window.setTimeout(dismiss, 5000);
    return () => window.clearTimeout(timer);
  }, [notice, noticeLeaving]);

  useEffect(() => {
    if (menu) {
      setMenuPanel(menu);
      const id = requestAnimationFrame(() => setMenuOpenClass(true));
      return () => cancelAnimationFrame(id);
    }
    setMenuOpenClass(false);
    const timer = window.setTimeout(() => setMenuPanel(null), 160);
    return () => window.clearTimeout(timer);
  }, [menu]);

  useEffect(() => {
    if (calPopover) {
      setCalShown(true);
      setCalMonth(new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1));
      const id = requestAnimationFrame(() => setCalOpenClass(true));
      return () => cancelAnimationFrame(id);
    }
    setCalOpenClass(false);
    const timer = window.setTimeout(() => setCalShown(false), 220);
    return () => window.clearTimeout(timer);
  }, [calPopover, calendarDate]);

  useEffect(() => {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{ level: number }>;
    };
    nav.getBattery?.().then((b) => setBattery(Math.round(b.level * 100))).catch(() => {});
  }, []);

  const name = ws.settings.userName || user?.displayName || user?.username || "Arjun";
  const overdue = Number(ws.stats.overdueCount || 0);
  const billReminder = useMemo(() => {
    const urgent = ws.bills.filter(
      (bill) => bill.reminderStatus === "EXPIRED" || bill.reminderStatus === "ABOUT_TO_EXPIRE"
    );
    urgent.sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999));
    return urgent[0] || null;
  }, [ws.bills]);
  const focused = [...windows].filter((w) => !w.minimized).sort((a, b) => b.z - a.z)[0];

  const cancelExit = (id: AppId) => {
    const timer = exitTimersRef.current[id];
    if (timer) {
      window.clearTimeout(timer);
      delete exitTimersRef.current[id];
    }
    setExitMotion((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const openApp = (id: AppId) => {
    cancelExit(id);
    setMenu(null);
    setCalPopover(false);
    setBounceId(id);
    window.setTimeout(() => setBounceId((cur) => (cur === id ? null : cur)), 900);
    if (id === "calendar") {
      cancelExit("tasks");
      const stack = calendarStack();
      setWindows((prev) => {
        const place = (app: "calendar" | "tasks", frame: Frame, z: number) => {
          const existing = prev.find((w) => w.id === app);
          return {
            id: app,
            query: existing?.query || "",
            ...frame,
            z,
            minimized: false,
            maximized: false,
          };
        };
        const rest = prev.filter((w) => w.id !== "calendar" && w.id !== "tasks");
        return normalizeZOrder([...rest, place("tasks", stack.tasks, 98), place("calendar", stack.calendar, 99)]);
      });
      return;
    }
    if (id === "niva") {
      setNivaLarge(false);
      setWindows((prev) => {
        const openHost = prev
          .filter((w) => !w.minimized && (w.id === "tasks" || w.id === "projects"))
          .sort((a, b) => b.z - a.z)[0];
        const hostId: "tasks" | "projects" = openHost?.id === "projects" ? "projects" : "tasks";
        cancelExit(hostId);
        const stack = nivaStack();
        const place = (app: AppId, frame: Frame, z: number) => {
          const existing = prev.find((w) => w.id === app);
          return {
            id: app,
            query: existing?.query || "",
            ...frame,
            z,
            minimized: false,
            maximized: false,
          };
        };
        const rest = prev.filter((w) => w.id !== hostId && w.id !== "niva");
        return normalizeZOrder([...rest, place(hostId, stack.host, 98), place("niva", stack.niva, 99)]);
      });
      return;
    }
    setWindows((prev) => {
      const existing = prev.find((w) => w.id === id);
      const next = existing
        ? prev.map((w) => (w.id === id ? { ...w, minimized: false } : w))
        : [...prev, { id, ...preset(id), z: 99, minimized: false, maximized: false, query: "" }];
      return normalizeZOrder(next, id);
    });
  };

  const patch = (id: AppId, partial: Partial<Win>) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, ...partial } : w)));
  };

  const openRecord = (app: AppId, next: DeskFocus, message: string) => {
    openApp(app);
    patch(app, { query: "" });
    setFocus(next);
    notify(message, true);
  };

  const placeNiva = (large: boolean) => {
    const stack = large ? nivaDetail() : nivaStack();
    setWindows((prev) => {
      const host = prev
        .filter((w) => !w.minimized && (w.id === "tasks" || w.id === "projects"))
        .sort((a, b) => b.z - a.z)[0];
      return prev.map((w) => {
        if (w.id === "niva") return { ...w, ...stack.niva, minimized: false };
        if (host && w.id === host.id) return { ...w, ...stack.host, minimized: false };
        return w;
      });
    });
  };

  const toggleNivaSize = () => {
    setNivaLarge((large) => {
      placeNiva(!large);
      return !large;
    });
  };

  const focusWindow = (id: AppId) => {
    setWindows((prev) => {
      const target = prev.find((w) => w.id === id);
      if (!target) return prev;
      const top = [...prev].filter((w) => !w.minimized).sort((a, b) => b.z - a.z)[0];
      if (top?.id === id) return prev;
      return normalizeZOrder(prev, id);
    });
  };

  const raiseWindow = (id: AppId) => {
    setChromeFocus({ id, token: Date.now() });
    setWindows((prev) =>
      normalizeZOrder(
        prev.map((w) => (w.id === id ? { ...w, minimized: false } : w)),
        id
      )
    );
  };

  const finishMinimize = (id: AppId) => {
    delete exitTimersRef.current[id];
    setExitMotion((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    minimizedStack.current = [...minimizedStack.current.filter((app) => app !== id), id];
    setWindows((prev) => {
      const updated = prev.map((w) => (w.id === id ? { ...w, minimized: true } : w));
      const next = updated.filter((win) => !win.minimized).sort((a, b) => b.z - a.z)[0];
      if (next) setChromeFocus({ id: next.id, token: Date.now() });
      return updated;
    });
  };

  const startMinimize = (id: AppId) => {
    if (exitMotion[id]) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finishMinimize(id);
      return;
    }
    setExitMotion((prev) => ({ ...prev, [id]: "min" }));
    exitTimersRef.current[id] = window.setTimeout(() => finishMinimize(id), 520);
  };

  const minimizeFront = () => {
    if (!focused) return;
    startMinimize(focused.id);
  };

  const restoreLast = () => {
    const id = [...minimizedStack.current].reverse().find((app) => windows.some((win) => win.id === app && win.minimized));
    if (!id) return;
    openApp(id);
    setChromeFocus({ id, token: Date.now() });
  };

  const finishClose = (id: AppId) => {
    delete exitTimersRef.current[id];
    setExitMotion((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setWindows((prev) => {
      const remaining = normalizeZOrder(prev.filter((win) => win.id !== id));
      const next = remaining.filter((win) => !win.minimized).sort((a, b) => b.z - a.z)[0];
      if (next) setChromeFocus({ id: next.id, token: Date.now() });
      return remaining;
    });
  };

  const startClose = (id: AppId) => {
    if (exitMotion[id]) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finishClose(id);
      return;
    }
    setExitMotion((prev) => ({ ...prev, [id]: "close" }));
    exitTimersRef.current[id] = window.setTimeout(() => finishClose(id), 180);
  };

  const closeFront = () => {
    if (!focused) return;
    startClose(focused.id);
  };

  const zoomFront = () => {
    const win = focused && windows.find((item) => item.id === focused.id);
    if (!win) return;
    if (win.maximized && win.before) {
      patch(win.id, { ...win.before, maximized: false, before: undefined });
      return;
    }
    patch(win.id, { ...zoomed(), maximized: true, before: { x: win.x, y: win.y, w: win.w, h: win.h } });
  };

  const nudgeFront = (dx: number, dy: number, dw = 0, dh = 0) => {
    const win = focused && windows.find((item) => item.id === focused.id);
    if (!win || win.maximized) return;
    patch(win.id, {
      x: Math.max(8, Math.min(window.innerWidth - 120, win.x + dx)),
      y: Math.max(30, Math.min(window.innerHeight - 80, win.y + dy)),
      w: Math.max(420, Math.min(window.innerWidth - 16, win.w + dw)),
      h: Math.max(320, Math.min(window.innerHeight - 40, win.h + dh)),
    });
  };

  const cycleWindows = (direction: 1 | -1) => {
    const open = windows.filter((win) => !win.minimized).sort((a, b) => a.z - b.z);
    if (open.length < 2) return;
    const index = Math.max(0, open.findIndex((win) => win.id === focused?.id));
    const next = open[(index + direction + open.length) % open.length];
    raiseWindow(next.id);
  };

  const streak = ws.habits.reduce((max, h) => Math.max(max, Number(h.streak || 0)), 0);
  const habitDots = useMemo(() => {
    return Array.from({ length: 5 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (4 - i));
      const key = isoDay(d);
      const done = ws.habits.some((h) => (h.completedDates || []).includes(key));
      return done;
    });
  }, [ws.habits]);

  const cells = monthMatrix(widgetMonth.getFullYear(), widgetMonth.getMonth());
  const clockLabel = now.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const timeLabel = now.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });

  const appProps = {
    ws,
    query: "",
    calendarDate,
    setCalendarDate,
    onLogout,
    focus,
    onOpenRecord: openRecord,
    onNotice: notify,
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (browserShortcut(event)) return;
      const action = matchDesktopAction(event);
      if (!action) return;
      if (searchOpen && action !== "search") return;
      if (guideOpen || arrangeOpen) return;
      event.preventDefault();
      setMenu(null);
      if (action === "search") {
        if (!searchOpen) setSearchOpen(true);
        return;
      }
      if (action === "guide") {
        setGuideOpen(true);
        return;
      }
      if (action === "cycle-next") cycleWindows(1);
      else if (action === "cycle-prev") cycleWindows(-1);
      else if (action === "minimize") minimizeFront();
      else if (action === "restore") restoreLast();
      else if (action === "close") closeFront();
      else if (action === "zoom") zoomFront();
      else if (action === "move-left") nudgeFront(-24, 0);
      else if (action === "move-right") nudgeFront(24, 0);
      else if (action === "move-up") nudgeFront(0, -24);
      else if (action === "move-down") nudgeFront(0, 24);
      else if (action === "resize-left") nudgeFront(0, 0, -24, 0);
      else if (action === "resize-right") nudgeFront(0, 0, 24, 0);
      else if (action === "resize-up") nudgeFront(0, 0, 0, -24);
      else if (action === "resize-down") nudgeFront(0, 0, 0, 24);
      else openApp(action.launch);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    const label = menu === "user" ? "Account" : menu;
    const timer = window.setTimeout(() => {
      document.querySelector<HTMLButtonElement>(`[role="menu"][aria-label="${label}"] [role="menuitem"]:not([disabled])`)?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [menu]);

  const renderApp = (win: Win) => {
    const props = { ...appProps, query: win.query };
    if (win.id === "tasks") return <TasksApp {...props} />;
    if (win.id === "projects") return <ProjectsApp {...props} />;
    if (win.id === "calendar") return <CalendarApp {...props} />;
    if (win.id === "money") return <MoneyApp {...props} />;
    if (win.id === "notes") return <NotesApp {...props} />;
    if (win.id === "habits") return <HabitsApp {...props} />;
    if (win.id === "growth") return <GrowthApp {...props} />;
    if (win.id === "maps") return <MapsApp {...props} />;
    if (win.id === "niva") {
      const { onOpenRecord: _openRecord, onNotice: _notice, ...nivaProps } = props;
      return (
        <NivaApp
          {...nivaProps}
          expanded={nivaLarge}
          onToggleSize={toggleNivaSize}
          onOpenApp={openApp}
          focus={focus?.kind === "niva" ? focus : null}
        />
      );
    }
    return <SettingsApp {...props} />;
  };

  const frontId = focused?.id;
  const fileCommand = (app: AppId) => !frontId || frontId === app;
  const menus: Record<string, Array<{ label: string; hint?: string; run: () => void; disabled?: boolean }>> = {
    file: [
      { label: "New Task", disabled: !fileCommand("tasks"), run: () => openRecord("tasks", { token: Date.now(), kind: "new-task", title: "" }, "New task") },
      { label: "New Note", disabled: !fileCommand("notes"), run: () => openRecord("notes", { token: Date.now(), kind: "new-note", title: "" }, "New note") },
      { label: "New Event", disabled: !fileCommand("calendar"), run: () => openRecord("calendar", { token: Date.now(), kind: "new-event", title: "" }, "New event") },
      { label: "New Transaction", disabled: !fileCommand("money"), run: () => openRecord("money", { token: Date.now(), kind: "new-tx", title: "" }, "New transaction") },
      { label: "New Project", disabled: !fileCommand("projects"), run: () => openRecord("projects", { token: Date.now(), kind: "new-project" }, "New project") },
      { label: "Close Window", hint: "Ctrl Alt W", disabled: !focused, run: closeFront },
    ],
    view: [
      {
        label: widgetsOn ? "Hide Desktop Widgets" : "Show Desktop Widgets",
        run: () => setWidgetsOn((value) => !value),
      },
      {
        label: "Show Desktop",
        disabled: !windows.some((win) => !win.minimized),
        run: () => {
          windows.filter((win) => !win.minimized).forEach((win) => {
            minimizedStack.current = [...minimizedStack.current.filter((id) => id !== win.id), win.id];
          });
          setWindows((prev) => prev.map((win) => ({ ...win, minimized: true })));
        },
      },
    ],
    go: LAUNCH_APPS.map((id, index) => ({
      label: APP_LABEL[id],
      hint: launchHint(index),
      run: () => openApp(id),
    })),
    window: [
      ...windows.map((win) => ({
        label: `${win.id === frontId ? "✓ " : ""}${APP_LABEL[win.id]}${win.minimized ? " (minimized)" : ""}`,
        run: () => {
          openApp(win.id);
          setChromeFocus({ id: win.id, token: Date.now() });
        },
      })),
      { label: "Minimize", hint: "Ctrl Alt M", disabled: !focused, run: minimizeFront },
      { label: "Restore Last", hint: "Ctrl Alt Shift M", disabled: !windows.some((win) => win.minimized), run: restoreLast },
      { label: "Zoom", hint: "Ctrl Alt Z", disabled: !focused, run: zoomFront },
      { label: "Cycle Windows", hint: "Ctrl Alt ]", disabled: windows.filter((win) => !win.minimized).length < 2, run: () => cycleWindows(1) },
      { label: "Move and Resize", hint: "Ctrl Alt arrows", disabled: !focused, run: () => setArrangeOpen(true) },
      { label: "Close Window", hint: "Ctrl Alt W", disabled: !focused, run: closeFront },
    ],
    help: [
      { label: "Keyboard Shortcuts", hint: "Ctrl Alt /", run: () => setGuideOpen(true) },
      { label: "About Dayflow OS", run: () => openApp("settings") },
    ],
  };

  const shiftCalMonth = (delta: number) => {
    setCalSlide(delta < 0 ? "prev" : "next");
    setCalMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
    window.setTimeout(() => setCalSlide(""), 260);
  };

  const popoverCells = monthMatrix(calMonth.getFullYear(), calMonth.getMonth());
  const popoverEvents = useMemo(() => {
    const day = isoDay(calendarDate);
    const events = ws.events
      .filter((event) => isoDay(new Date(event.startsAt)) === day)
      .map((event) => event.title);
    const bills = ws.bills
      .filter((bill) => bill.expiresOn && isoDay(new Date(bill.expiresOn)) === day)
      .map((bill) => bill.title);
    return [...events, ...bills];
  }, [ws.events, ws.bills, calendarDate]);

  const dockMagnify = (clientX: number | null) => {
    if (clientX === null) {
      setDockSettling(true);
      setDockScales(DOCK_APPS.map(() => 1));
      setDockTip(null);
      return;
    }
    setDockSettling(false);
    const root = dockRef.current;
    if (!root) return;
    const buttons = root.querySelectorAll<HTMLElement>("[data-dock-id]");
    const next: number[] = [];
    let tip: number | null = null;
    buttons.forEach((btn, index) => {
      const rect = btn.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const d = clientX - center;
      const scale = 1 + (1.75 - 1) * Math.exp(-(d * d) / (2 * 58 * 58));
      next.push(scale);
      if (Math.abs(d) < rect.width * 0.55) tip = index;
    });
    setDockScales(next.length ? next : DOCK_APPS.map(() => 1));
    setDockTip(tip);
  };

  return (
    <div
      className={`pc-root fixed inset-0 z-[80] overflow-hidden text-[#1c1c1e] ${look.appearance === "dark" ? "pc-dark" : ""}`}
      onPointerDown={(e) => {
        const target = e.target as HTMLElement;
        if (!target.closest("[data-menu]")) setMenu(null);
        if (!target.closest("[data-cal-popover]")) setCalPopover(false);
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={WALLPAPERS.find((item) => item.id === look.wallpaper)?.src || WALLPAPERS[0].src}
        alt=""
        className="absolute inset-0 w-full h-full object-cover"
      />
      {notice && (
        <div
          role="status"
          className={`pc-notice ${notice.ok ? "ok" : "err"} ${noticeOpen && !noticeLeaving ? "open" : ""} ${noticeLeaving ? "leaving" : ""}`}
          onPointerEnter={() => {
            noticeHover.current = true;
          }}
          onPointerLeave={() => {
            noticeHover.current = false;
          }}
        >
          {notice.text}
        </div>
      )}

      <header className="pc-menu pc-ink absolute inset-x-0 top-0 h-[28px] z-[70] flex items-center px-3 gap-1 text-[13px]">
        <span className="font-bold tracking-tight px-1.5">Dayflow</span>
        {focused && (
          <span className="font-semibold px-1.5">{APP_LABEL[focused.id]}</span>
        )}
        {["File", "View", "Go", "Window", "Help"].map((item) => (
          <span key={item} className="relative" data-menu>
            <button
              ref={item === "Help" ? helpButtonRef : undefined}
              type="button"
              data-menu-button={item}
              aria-haspopup="menu"
              aria-expanded={menu === item}
              className={`px-2 h-[22px] rounded-[5px] ${menu === item ? "bg-[rgba(120,120,128,0.25)]" : "hover:bg-black/[0.06]"}`}
              onClick={() => {
                setCalPopover(false);
                setMenu((cur) => (cur === item ? null : item));
              }}
              onMouseEnter={() => {
                if (menu && menu !== item && menu !== "user") setMenu(item);
              }}
              onKeyDown={(event) => {
                const names = ["File", "View", "Go", "Window", "Help"];
                const index = names.indexOf(item);
                if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setMenu(item);
                } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                  event.preventDefault();
                  const next = names[(index + (event.key === "ArrowRight" ? 1 : -1) + names.length) % names.length];
                  if (menu) setMenu(next);
                  document.querySelector<HTMLButtonElement>(`[data-menu-button="${next}"]`)?.focus();
                }
              }}
            >
              {item}
            </button>
            {menuPanel === item && (
              <div
                role="menu"
                aria-label={item}
                className={`pc-menu-panel absolute left-0 top-[24px] min-w-[250px] ${menuOpenClass ? "open" : ""}`}
                onKeyDown={(event) => {
                  const items = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([aria-disabled="true"])');
                  const list = Array.from(items);
                  const index = list.indexOf(document.activeElement as HTMLButtonElement);
                  const names = ["File", "View", "Go", "Window", "Help"];
                  if (event.key === "Escape") {
                    event.preventDefault();
                    setMenu(null);
                    document.querySelector<HTMLButtonElement>(`[data-menu-button="${item}"]`)?.focus();
                  } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    const next = event.key === "ArrowDown" ? (index + 1) % list.length : (index - 1 + list.length) % list.length;
                    list[next]?.focus();
                  } else if (event.key === "Home") {
                    event.preventDefault();
                    list[0]?.focus();
                  } else if (event.key === "End") {
                    event.preventDefault();
                    list[list.length - 1]?.focus();
                  } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                    event.preventDefault();
                    const menuIndex = names.indexOf(item);
                    const next = names[(menuIndex + (event.key === "ArrowRight" ? 1 : -1) + names.length) % names.length];
                    setMenu(next);
                    document.querySelector<HTMLButtonElement>(`[data-menu-button="${next}"]`)?.focus();
                  }
                }}
              >
                {(menus[item.toLowerCase()] || []).map((entry) => (
                  <button
                    key={entry.label}
                    type="button"
                    role="menuitem"
                    aria-disabled={entry.disabled || undefined}
                    disabled={entry.disabled}
                    onClick={(event) => {
                      if (entry.disabled) return;
                      event.currentTarget.classList.add("blink");
                      window.setTimeout(() => {
                        entry.run();
                        setMenu(null);
                      }, 140);
                    }}
                    className="pc-mi pc-command"
                  >
                    <span>{entry.label}</span>
                    {entry.hint && <span className="text-[11px] tracking-wide opacity-60">{entry.hint}</span>}
                  </button>
                ))}
              </div>
            )}
          </span>
        ))}
        <div className="flex-1" />
        <button
          type="button"
          aria-label="Search Dayflow"
          aria-keyshortcuts="Control+Alt+K"
          onClick={() => {
            setMenu(null);
            setCalPopover(false);
            setSearchOpen(true);
          }}
          className="h-[22px] px-2 mr-2 rounded-md bg-black/[0.06] hover:bg-black/10 text-[12px] font-medium inline-flex items-center gap-2"
        >
          Search
          <span className="text-[10px] opacity-70">Ctrl Alt K</span>
        </button>
        <div className="pc-ink flex items-center gap-2.5 pr-1 text-[12px] font-medium">
          <WifiIcon />
          <span className="inline-flex items-center gap-1">
            <BatteryIcon />
            {battery !== null && <span>{battery}%</span>}
          </span>
          <span className="relative" data-cal-popover data-menu>
            <button
              type="button"
              aria-label="Open calendar"
              aria-haspopup="dialog"
              aria-expanded={calPopover}
              className={`h-[22px] px-1.5 rounded-[5px] ${calPopover ? "bg-[rgba(120,120,128,0.25)]" : "hover:bg-black/[0.06]"}`}
              onClick={() => {
                setMenu(null);
                setCalPopover((v) => !v);
              }}
            >
              {clockLabel}&nbsp;&nbsp;{timeLabel}
            </button>
            {calShown && (
              <div
                role="dialog"
                aria-label="Calendar"
                className={`pc-glass pc-popover absolute right-0 top-8 w-[290px] p-3.5 rounded-[14px] z-[60] text-left ${calOpenClass ? "open" : ""}`}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    setCalPopover(false);
                  } else if (event.key === "t" || event.key === "T") {
                    event.preventDefault();
                    const today = new Date();
                    setCalendarDate(today);
                    setCalMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                  } else if (event.key === "PageUp") {
                    event.preventDefault();
                    shiftCalMonth(-1);
                  } else if (event.key === "PageDown") {
                    event.preventDefault();
                    shiftCalMonth(1);
                  }
                }}
              >
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[13px] font-semibold">
                    {calMonth.toLocaleDateString("en-US", { month: "long" })}{" "}
                    <span className="font-normal text-[rgba(60,60,67,0.6)]">{calMonth.getFullYear()}</span>
                  </p>
                  <div className="flex items-center gap-0.5">
                    <button type="button" aria-label="Previous month" className="w-[22px] h-[22px] rounded-md hover:bg-black/[0.06] text-[13px]" onClick={() => shiftCalMonth(-1)}>‹</button>
                    <button type="button" className="h-[22px] px-1.5 rounded-md hover:bg-black/[0.06] text-[11px] font-medium" onClick={() => { const t = new Date(); setCalendarDate(t); setCalMonth(new Date(t.getFullYear(), t.getMonth(), 1)); }}>Today</button>
                    <button type="button" aria-label="Next month" className="w-[22px] h-[22px] rounded-md hover:bg-black/[0.06] text-[13px]" onClick={() => shiftCalMonth(1)}>›</button>
                  </div>
                </div>
                <div className="grid grid-cols-7 text-center text-[11px] text-[rgba(60,60,67,0.6)] mb-1">
                  {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                    <span key={`${d}-${i}`}>{d}</span>
                  ))}
                </div>
                <div className={`grid grid-cols-7 grid-rows-6 text-center pc-cal-grid ${calSlide === "prev" ? "slide-prev" : calSlide === "next" ? "slide-next" : ""}`}>
                  {popoverCells.map((day, i) => {
                    const inMonth = day !== null;
                    const date = inMonth ? new Date(calMonth.getFullYear(), calMonth.getMonth(), day) : null;
                    const isToday = Boolean(date && sameDay(date, now));
                    const selected = Boolean(date && sameDay(date, calendarDate));
                    return (
                      <button
                        key={i}
                        type="button"
                        disabled={!inMonth}
                        onClick={() => {
                          if (!date) return;
                          setCalendarDate(date);
                          if (date.getMonth() !== calMonth.getMonth()) {
                            setCalMonth(new Date(date.getFullYear(), date.getMonth(), 1));
                          }
                          openApp("calendar");
                          setCalPopover(false);
                        }}
                        className={`pc-day-cell relative h-8 inline-flex items-center justify-center text-[12px] font-medium ${
                          !inMonth ? "opacity-0 pointer-events-none" : selected ? "text-white" : isToday ? "text-white" : "text-[#1d1d1f]"
                        }`}
                      >
                        {inMonth && !selected && !isToday && <span className="pc-day-hover" />}
                        <span
                          className={`relative z-[1] w-7 h-7 rounded-full inline-flex items-center justify-center ${
                            isToday ? "bg-[var(--pc-today)] font-bold" : selected ? "bg-[var(--pc-accent)] font-semibold" : ""
                          }`}
                        >
                          {day || ""}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 pt-2 border-t border-black/10">
                  <p className="text-[12px] font-semibold mb-1">
                    {calendarDate.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
                  </p>
                  {popoverEvents.length ? (
                    <ul className="space-y-0.5">
                      {popoverEvents.slice(0, 4).map((title) => (
                        <li key={title} className="text-[12px] truncate text-[rgba(60,60,67,0.85)]">{title}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[12px] text-[rgba(60,60,67,0.6)]">No events</p>
                  )}
                </div>
              </div>
            )}
          </span>
          <span className="relative" data-menu>
            <button
              type="button"
              data-menu-button="Account"
              aria-label="Account"
              aria-haspopup="menu"
              aria-expanded={menu === "user"}
              onClick={() => setMenu((cur) => (cur === "user" ? null : "user"))}
              onMouseEnter={() => {
                if (menu && menu !== "user") setMenu("user");
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setMenu("user");
                } else if (event.key === "Escape") {
                  setMenu(null);
                }
              }}
              className="w-[22px] h-[22px] rounded-full overflow-hidden border border-white/70"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/avatar.jpg" alt="" className="w-full h-full object-cover" />
            </button>
            {menuPanel === "user" && (
              <div
                role="menu"
                aria-label="Account"
                className={`pc-menu-panel absolute right-0 top-7 w-40 text-left ${menuOpenClass ? "open" : ""}`}
                onKeyDown={(event) => {
                  const items = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]');
                  const list = Array.from(items);
                  const index = list.indexOf(document.activeElement as HTMLButtonElement);
                  if (event.key === "Escape") {
                    event.preventDefault();
                    setMenu(null);
                    document.querySelector<HTMLButtonElement>('[data-menu-button="Account"]')?.focus();
                  } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    const next = event.key === "ArrowDown" ? (index + 1) % list.length : (index - 1 + list.length) % list.length;
                    list[next]?.focus();
                  }
                }}
              >
                <span className="block px-2.5 py-1 text-[12px] font-semibold">{look.showName ? name : "Account"}</span>
                <div className="pc-msep" />
                <button
                  type="button"
                  role="menuitem"
                  className="pc-mi"
                  onClick={(event) => {
                    event.currentTarget.classList.add("blink");
                    window.setTimeout(() => {
                      setMenu(null);
                      openApp("settings");
                    }, 140);
                  }}
                >
                  Settings
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="pc-mi text-[#b4233a]"
                  onClick={(event) => {
                    event.currentTarget.classList.add("blink");
                    window.setTimeout(() => {
                      setMenu(null);
                      onLogout();
                    }, 140);
                  }}
                >
                  Log Out
                </button>
              </div>
            )}
          </span>
        </div>
      </header>

      <div className="absolute left-5 top-[48px] bottom-[94px] z-[5] flex flex-col flex-wrap content-start gap-y-2.5 gap-x-3 max-w-[164px]">
        {DESKTOP_APPS.map((id, index) => (
          <button
            key={id}
            type="button"
            aria-label={appLaunchLabel(id, index)}
            aria-keyshortcuts={`Control+Alt+${index + 1}`}
            onClick={() => openApp(id)}
            onKeyDown={(event) => {
              if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
              event.preventDefault();
              const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button");
              if (!buttons?.length) return;
              const list = Array.from(buttons);
              const at = list.indexOf(event.currentTarget);
              const next = list[(at + (event.key === "ArrowDown" ? 1 : -1) + list.length) % list.length];
              next?.focus();
            }}
            className="flex flex-col items-center gap-1 group"
          >
            <AppTile id={id} size={46} />
            <span className="text-[11px] font-medium text-white pc-label leading-none text-center">
              {APP_LABEL[id]}
            </span>
          </button>
        ))}
      </div>

      <div className="absolute inset-x-0 top-[18%] z-[2] text-center pointer-events-none px-6">
        <p className="text-[12px] tracking-[0.42em] font-semibold text-white/85 pc-label">
          DAYFLOW OS
        </p>
        <h1 className="font-display text-[40px] md:text-[46px] font-semibold text-white mt-2 pc-label leading-tight">
          {greetingFor(now)}
          {look.showName && (
            <>
              , <span className="text-[#d7e3c4]">{name}</span>
            </>
          )}
        </h1>
        <svg viewBox="0 0 140 16" className="w-28 h-4 mx-auto mt-1" aria-hidden>
          <path d="M6 10 C 36 2, 60 3, 82 9 C 98 13, 116 10, 134 5" stroke="#8fbf7a" strokeWidth="3" fill="none" strokeLinecap="round" />
        </svg>
      </div>

      {widgetsOn && (
        <>
          <aside className="absolute right-5 top-[48px] z-[3] w-[248px] space-y-2.5">
            <section className="pc-glass rounded-[18px] px-3 py-2.5">
              <div className="flex items-center justify-between mb-1 px-0.5">
                <button type="button" aria-label="Previous month" className="w-5 h-5 text-[13px] text-[#3a3a3c]" onClick={() => setWidgetMonth(new Date(widgetMonth.getFullYear(), widgetMonth.getMonth() - 1, 1))}>‹</button>
                <p className="text-[13px] font-semibold">
                  {widgetMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
                </p>
                <button type="button" aria-label="Next month" className="w-5 h-5 text-[13px] text-[#3a3a3c]" onClick={() => setWidgetMonth(new Date(widgetMonth.getFullYear(), widgetMonth.getMonth() + 1, 1))}>›</button>
              </div>
              <div className="grid grid-cols-7 text-center text-[9px] font-semibold text-[#6e6e73] mb-0.5">
                {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 grid-rows-6 text-center text-[11px] font-medium">
                {cells.map((day, i) => {
                  const date = day ? new Date(widgetMonth.getFullYear(), widgetMonth.getMonth(), day) : null;
                  const isToday = Boolean(date && sameDay(date, now));
                  const selected = Boolean(date && sameDay(date, calendarDate));
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={!day}
                      onClick={() => {
                        if (!date) return;
                        setCalendarDate(date);
                        openApp("calendar");
                      }}
                      className={`pc-day-cell relative h-6 inline-flex items-center justify-center ${
                        !day ? "opacity-0" : selected ? "text-white" : isToday ? "text-white" : "text-[#1c1c1e]"
                      }`}
                    >
                      {day && !selected && !isToday && <span className="pc-day-hover" />}
                      <span
                        className={`relative z-[1] w-5 h-5 rounded-full inline-flex items-center justify-center ${
                          isToday ? "bg-[var(--pc-today)] font-bold" : selected ? "bg-[var(--pc-accent)] font-semibold" : ""
                        }`}
                      >
                        {day || ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="pc-glass rounded-[18px] px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold leading-none">Today&apos;s Focus</p>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${look.notifications && overdue ? "bg-[#f8d5da] text-[#b4233a]" : "bg-[#e5f6eb] text-[#1f6b45]"}`}>
                  {look.notifications && overdue ? `${overdue} overdue` : "On track"}
                </span>
              </div>
              <p className="text-[11px] text-[#4d554f] mt-1">Stay on track</p>
              <button type="button" onClick={() => openApp("tasks")} className="mt-2 h-7 px-2.5 rounded-full bg-[#1f6b45] text-white text-[11px] font-semibold">
                Open Tasks →
              </button>
              {billReminder && (
                <div className="mt-2">
                  <OpenInMenu
                    className="flex items-center justify-between gap-2"
                    ariaLabel={`Open ${billReminder.title} in Money`}
                    actions={[
                      {
                        id: "money",
                        label: "Open in Money",
                        run: () =>
                          openRecord(
                            "money",
                            { token: Date.now(), kind: "bill", billId: billReminder._id },
                            "Opened this reminder in Money"
                          ),
                      },
                    ]}
                  >
                    <p className="min-w-0 text-[11px] text-[#4d554f] truncate">{billReminder.title}</p>
                  </OpenInMenu>
                </div>
              )}
            </section>

            <section className="pc-glass rounded-[18px] px-3 py-2.5 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold text-[#3a3a3c]">Habit Streak</p>
                <p className="text-[20px] font-semibold leading-none mt-0.5">{streak} days</p>
              </div>
              <button type="button" onClick={() => openApp("habits")} className="flex gap-1" aria-label="Open habits">
                {habitDots.map((done, i) => (
                  <span
                    key={i}
                    className={`w-4 h-4 rounded-full inline-flex items-center justify-center text-[9px] ${done ? "bg-[#1f6b45] text-white" : "border border-[#8aa090] text-transparent"}`}
                  >
                    ✓
                  </span>
                ))}
              </button>
            </section>
          </aside>

          <button
            type="button"
            onClick={() => openApp("notes")}
            className="pc-glass absolute left-[96px] bottom-[92px] z-[3] w-[196px] rounded-[16px] p-2.5 text-left"
          >
            <div className="flex items-center justify-between mb-2">
              <p className="text-[13px] font-semibold">Quick Notes</p>
              <span className="text-[#8e8e93] tracking-widest text-[12px]">•••</span>
            </div>
            <p className="text-[13px] text-[#1c1c1e] flex items-start gap-2">
              <span className="mt-0.5 w-3.5 h-3.5 rounded-[3px] border border-[#8e8e93] inline-block shrink-0" />
              <span className="line-clamp-2">{ws.notes[0]?.title || "Nothing captured yet"}</span>
            </p>
            <span className="absolute bottom-0 right-0 w-0 h-0 border-l-[16px] border-l-transparent border-b-[16px] border-b-[#7d9a62] rounded-br-[16px]" />
          </button>
        </>
      )}

      {windows.map((win) =>
        win.minimized ? null : (
          <PcWindow
            key={win.id}
            app={win.id}
            frame={{ x: win.x, y: win.y, w: win.w, h: win.h }}
            z={win.z}
            focused={focused?.id === win.id}
            maximized={win.maximized}
            query={win.query}
            bellCount={look.notifications ? overdue : 0}
            onQuery={(query) => patch(win.id, { query })}
            onFocus={() => focusWindow(win.id)}
            exitMotion={exitMotion[win.id] || null}
            onClose={() => startClose(win.id)}
            onMinimize={() => startMinimize(win.id)}
            onZoom={() => {
              if (focused?.id !== win.id) focusWindow(win.id);
              if (win.maximized && win.before) {
                patch(win.id, { ...win.before, maximized: false, before: undefined });
              } else {
                patch(win.id, { ...zoomed(), maximized: true, before: { x: win.x, y: win.y, w: win.w, h: win.h } });
              }
            }}
            onRestoreDrag={(restored) => {
              patch(win.id, { ...restored, maximized: false, before: undefined });
            }}
            onArrange={() => {
              focusWindow(win.id);
              setArrangeOpen(true);
            }}
            chromeToken={chromeFocus?.id === win.id ? chromeFocus.token : 0}
            onFrame={(frame) => patch(win.id, frame)}
          >
            {renderApp(win)}
          </PcWindow>
        )
      )}

      <PcSearch
        open={searchOpen}
        ws={ws}
        onClose={() => setSearchOpen(false)}
        onOpenApp={(id) => {
          openApp(id);
          patch(id, { query: "" });
        }}
        onFocus={setFocus}
      />

      {guideOpen && (
        <div className="absolute inset-0 z-[90] flex items-center justify-center bg-black/30 p-4" onMouseDown={() => { setGuideOpen(false); helpButtonRef.current?.focus(); }}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pc-shortcuts-title"
            className="w-[440px] max-w-full rounded-2xl bg-white p-4 text-[#1c1c1e] shadow-2xl"
            onMouseDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => dialogKeys(event, () => { setGuideOpen(false); helpButtonRef.current?.focus(); })}
          >
            <h2 id="pc-shortcuts-title" className="text-[18px] font-semibold">Keyboard shortcuts</h2>
            <p className="mt-1 text-[12px] text-[#6e6e73]">These use Ctrl and Alt together, so refresh, the address bar, print, and browser tabs keep their own shortcuts.</p>
            <ul className="mt-3 space-y-1.5">
              {SHORTCUT_GUIDE.map((row) => (
                <li key={row.keys} className="flex items-baseline justify-between gap-3 text-[13px]">
                  <span>{row.label}</span>
                  <span className="shrink-0 text-[11px] font-semibold text-[#1f6b45]">{row.keys}</span>
                </li>
              ))}
            </ul>
            <button type="button" autoFocus className="mt-4 h-8 px-3 rounded-lg bg-[#1f6b45] text-white text-[12px] font-semibold" onClick={() => { setGuideOpen(false); helpButtonRef.current?.focus(); }}>
              Done
            </button>
          </div>
        </div>
      )}

      {arrangeOpen && focused && (
        <ArrangeDialog
          frame={focused}
          onChange={(partial) => patch(focused.id, partial)}
          onClose={() => {
            setArrangeOpen(false);
            setChromeFocus({ id: focused.id, token: Date.now() });
          }}
        />
      )}

      <nav
        ref={dockRef}
        className="pc-dock absolute left-1/2 -translate-x-1/2 bottom-2.5 z-[60] flex gap-1.5 px-2.5 py-1.5 rounded-[20px]"
        aria-label="Dock"
        onPointerMove={(event) => {
          if (dockRaf.current) cancelAnimationFrame(dockRaf.current);
          const x = event.clientX;
          dockRaf.current = requestAnimationFrame(() => dockMagnify(x));
        }}
        onPointerLeave={() => {
          if (dockRaf.current) cancelAnimationFrame(dockRaf.current);
          dockMagnify(null);
        }}
      >
        {DOCK_APPS.map((id, index) => {
          const running = windows.some((w) => w.id === id);
          const launchIndex = LAUNCH_APPS.indexOf(id);
          const viewportScale = viewportH < 720 ? 0.84 : viewportH < 820 ? 0.92 : 1;
          const base = Math.round((id === "niva" ? 48 : 44) * viewportScale * (look.dockSize === "compact" ? 0.78 : look.dockSize === "large" ? 1.18 : 1));
          const scale = dockScales[index] || 1;
          const size = Math.round(base * scale);
          return (
            <button
              key={id}
              type="button"
              data-dock-id={id}
              aria-label={launchIndex >= 0 ? appLaunchLabel(id, launchIndex) : `Open ${APP_LABEL[id]}`}
              aria-current={focused?.id === id ? "true" : undefined}
              aria-keyshortcuts={launchIndex >= 0 ? `Control+Alt+${launchIndex === 9 ? 0 : launchIndex + 1}` : undefined}
              onClick={() => {
                const win = windows.find((item) => item.id === id);
                if (win && !win.minimized && focused?.id === id) {
                  minimizeFront();
                  return;
                }
                openApp(id);
                setChromeFocus({ id, token: Date.now() });
              }}
              onKeyDown={(event) => {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                event.preventDefault();
                const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button");
                if (!buttons?.length) return;
                const list = Array.from(buttons);
                const at = list.indexOf(event.currentTarget);
                const next = list[(at + (event.key === "ArrowRight" ? 1 : -1) + list.length) % list.length];
                next?.focus();
              }}
              className={`pc-dock-item ${dockSettling ? "settling" : ""} ${bounceId === id ? "pc-dock-bounce" : ""}`}
              style={{ width: size, height: size }}
            >
              <span className={`pc-dock-tip ${dockTip === index ? "show" : ""}`}>{APP_LABEL[id]}</span>
              <AppTile id={id} size={size} dock />
              {running && (
                <span className="pc-dock-dot absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full" />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

function dialogKeys(event: React.KeyboardEvent, onClose: () => void) {
  if (event.key === "Escape") {
    event.preventDefault();
    onClose();
    return;
  }
  if (event.key !== "Tab") return;
  const root = event.currentTarget as HTMLElement;
  const list = Array.from(root.querySelectorAll<HTMLElement>("button, input, select, textarea, a[href]")).filter(
    (el) => !el.hasAttribute("disabled")
  );
  if (!list.length) return;
  const first = list[0];
  const last = list[list.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function ArrangeDialog({
  frame,
  onChange,
  onClose,
}: {
  frame: Win;
  onChange: (partial: Partial<Frame>) => void;
  onClose: () => void;
}) {
  const nudge = (dx: number, dy: number, dw = 0, dh = 0) => {
    if (frame.maximized) return;
    onChange({
      x: Math.max(8, frame.x + dx),
      y: Math.max(36, frame.y + dy),
      w: Math.max(420, frame.w + dw),
      h: Math.max(320, frame.h + dh),
    });
  };
  return (
    <div className="absolute inset-0 z-[90] flex items-center justify-center bg-black/30 p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pc-arrange-title"
        className="w-[380px] max-w-full rounded-2xl bg-white p-4 text-[#1c1c1e] shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => dialogKeys(event, onClose)}
      >
        <h2 id="pc-arrange-title" className="text-[18px] font-semibold">Move and resize {APP_LABEL[frame.id]}</h2>
        <p className="mt-1 text-[12px] text-[#6e6e73]">Use the fields or the buttons. Dragging the title bar still works with a pointer.</p>
        {frame.maximized ? (
          <p className="mt-3 text-[13px]">Zoom the window back before moving it.</p>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="text-[12px] text-[#6e6e73]">Left
              <input autoFocus type="number" aria-label="Window left" value={Math.round(frame.x)} onChange={(event) => onChange({ x: Number(event.target.value) })} className="mt-1 w-full h-8 px-2 rounded-lg bg-[#f6f6f4] text-[13px] text-[#1c1c1e]" />
            </label>
            <label className="text-[12px] text-[#6e6e73]">Top
              <input type="number" aria-label="Window top" value={Math.round(frame.y)} onChange={(event) => onChange({ y: Number(event.target.value) })} className="mt-1 w-full h-8 px-2 rounded-lg bg-[#f6f6f4] text-[13px] text-[#1c1c1e]" />
            </label>
            <label className="text-[12px] text-[#6e6e73]">Width
              <input type="number" aria-label="Window width" value={Math.round(frame.w)} onChange={(event) => onChange({ w: Math.max(420, Number(event.target.value)) })} className="mt-1 w-full h-8 px-2 rounded-lg bg-[#f6f6f4] text-[13px] text-[#1c1c1e]" />
            </label>
            <label className="text-[12px] text-[#6e6e73]">Height
              <input type="number" aria-label="Window height" value={Math.round(frame.h)} onChange={(event) => onChange({ h: Math.max(320, Number(event.target.value)) })} className="mt-1 w-full h-8 px-2 rounded-lg bg-[#f6f6f4] text-[13px] text-[#1c1c1e]" />
            </label>
            <div className="col-span-2 flex flex-wrap gap-1.5">
              {(
                [
                  ["Left", () => nudge(-24, 0)],
                  ["Right", () => nudge(24, 0)],
                  ["Up", () => nudge(0, -24)],
                  ["Down", () => nudge(0, 24)],
                  ["Narrower", () => nudge(0, 0, -24, 0)],
                  ["Wider", () => nudge(0, 0, 24, 0)],
                  ["Shorter", () => nudge(0, 0, 0, -24)],
                  ["Taller", () => nudge(0, 0, 0, 24)],
                ] as Array<[string, () => void]>
              ).map(([label, run]) => (
                <button key={label} type="button" className="h-8 px-2.5 rounded-lg bg-[#f3f3f1] text-[12px] font-semibold" onClick={run}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        <button type="button" autoFocus={frame.maximized} className="mt-4 h-8 px-3 rounded-lg bg-[#1f6b45] text-white text-[12px] font-semibold" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}

function WifiIcon() {
  return (
    <svg width="15" height="12" viewBox="0 0 15 12" aria-hidden>
      <path d="M1 4.2c3.6-3 9.4-3 13 0" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <path d="M3.2 6.6c2.4-2 6.2-2 8.6 0" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <path d="M5.6 9c1.1-.9 2.7-.9 3.8 0" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <circle cx="7.5" cy="11" r="0.8" fill="currentColor" />
    </svg>
  );
}

function BatteryIcon() {
  return (
    <svg width="22" height="11" viewBox="0 0 22 11" aria-hidden>
      <rect x="0.6" y="0.6" width="18" height="9.8" rx="2" stroke="currentColor" strokeWidth="1.2" fill="none" />
      <rect x="2" y="2" width="12" height="7" rx="1" fill="currentColor" />
      <rect x="19.2" y="3.4" width="1.6" height="4.2" rx="0.6" fill="currentColor" />
    </svg>
  );
}
