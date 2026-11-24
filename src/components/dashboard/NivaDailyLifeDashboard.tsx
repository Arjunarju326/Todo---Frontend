"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Sparkles,
  ListTodo,
  CalendarDays,
  BookOpen,
  ArrowRight,
  RefreshCw,
  Target,
  BarChart3,
  Lightbulb,
} from "lucide-react";
import { SMRTI_AVATARS } from "@/lib/smrtiAvatars";
import type { NavTab } from "../Navbar";

type PlanBlock = {
  start?: string;
  end?: string;
  type?: string;
  title?: string;
};

type DayPlan = {
  summary?: string;
  time_blocks?: PlanBlock[];
  learning_target?: { topic?: string; duration_minutes?: number };
  focus_task_id?: number | null;
};

type Briefing = {
  greeting?: string;
  taskNudge?: string;
  methodTip?: string;
  newsBite?: string;
  responsibilityFocus?: string;
  stats?: { openCount?: number; overdueCount?: number; dueTodayCount?: number };
};

const PENDING_PROMPT_KEY = "niva_pending_prompt";

const QUICK_RECS = [
  {
    id: "plan",
    title: "Plan your week",
    blurb: "Priorities and focus blocks",
    prompt: "Help me plan my week and suggest what to focus on",
    icon: CalendarDays,
    className: "bg-[#e7f3e4] text-[#1f4d36]",
    iconWrap: "bg-[#cfe3cb]",
  },
  {
    id: "focus",
    title: "Focus today",
    blurb: "What matters most now",
    prompt: "What should I focus on today based on my open tasks?",
    icon: Target,
    className: "bg-[#fce8e6] text-[#7a2e28]",
    iconWrap: "bg-[#f5d0cb]",
  },
  {
    id: "track",
    title: "Track progress",
    blurb: "Open, overdue, done",
    prompt: "Summarize my progress and what is overdue",
    icon: BarChart3,
    className: "bg-[#e4f4f2] text-[#1d5c56]",
    iconWrap: "bg-[#c8e6e1]",
  },
  {
    id: "learn",
    title: "Learn something",
    blurb: "One small skill block",
    prompt: "Suggest one small Python or AI topic I can learn today",
    icon: BookOpen,
    className: "bg-[#ece6f7] text-[#4b3580]",
    iconWrap: "bg-[#ddd0f2]",
  },
];

type Props = {
  open: boolean;
  onClose: () => void;
  userName: string;
  onNavigate: (tab: NavTab) => void;
  dueToday?: number;
  overdue?: number;
  openTasks?: number;
};

export default function NivaDailyLifeDashboard({
  open,
  onClose,
  userName,
  onNavigate,
  dueToday = 0,
  overdue = 0,
  openTasks = 0,
}: Props) {
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [plan, setPlan] = useState<DayPlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [briefRes, planRes] = await Promise.all([
        fetch("/api/assistant/briefing", { credentials: "include" }),
        fetch("/api/niva/day/today", { credentials: "include" }),
      ]);
      if (briefRes.ok) {
        const b = await briefRes.json();
        setBriefing(b?.briefing || b || null);
      }
      if (planRes.ok) {
        const p = await planRes.json();
        setPlan(p.plan || null);
      }
    } catch {
      /* keep last good state */
    } finally {
      setLoading(false);
    }
  }, []);

  const askNiva = (prompt: string) => {
    try {
      sessionStorage.setItem(PENDING_PROMPT_KEY, prompt);
    } catch {
      /* ignore */
    }
    onClose();
    onNavigate("smrti");
  };

  const smartRecs = useMemo(() => {
    const items: { id: string; title: string; body: string; prompt: string }[] =
      [];
    if (briefing?.taskNudge) {
      items.push({
        id: "nudge",
        title: "Next focus",
        body: briefing.taskNudge,
        prompt: `Help me with this: ${briefing.taskNudge}`,
      });
    }
    if (briefing?.responsibilityFocus) {
      items.push({
        id: "resp",
        title: "Responsibility check",
        body: briefing.responsibilityFocus,
        prompt: "What responsibilities should I prioritize today?",
      });
    }
    if (briefing?.methodTip) {
      items.push({
        id: "method",
        title: "Method tip",
        body: briefing.methodTip,
        prompt: `Expand on this tip and turn it into steps: ${briefing.methodTip}`,
      });
    }
    const overdueN = briefing?.stats?.overdueCount ?? overdue;
    if (overdueN > 0) {
      items.push({
        id: "overdue",
        title: "Clear overdue",
        body: "You have overdue work — start there before new tasks.",
        prompt: "List my overdue tasks and help me clear the top one first",
      });
    }
    return items.slice(0, 3);
  }, [briefing, overdue]);

  useEffect(() => {
    if (!open) return;
    void load();
  }, [open, load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !mounted) return null;

  const stats = briefing?.stats;
  const openCount = stats?.openCount ?? openTasks;
  const dueCount = stats?.dueTodayCount ?? dueToday;
  const overdueCount = stats?.overdueCount ?? overdue;
  const blocks = (plan?.time_blocks || []).filter((b) => b.type !== "break").slice(0, 4);

  // Portal to body so fixed stacking escapes main's z-10 context
  // (otherwise the mobile bottom nav at z-40 covers Talk / Open tasks).
  return createPortal(
    <div className="contents">
      <button
        type="button"
        aria-label="Close Niva dashboard"
        className="fixed inset-0 z-[80] bg-[#0e241c]/25 backdrop-blur-[2px] animate-df-fade-in"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Niva Daily Life Dashboard"
        className="fixed top-0 right-0 z-[90] h-full w-full max-w-none md:max-w-none md:w-[min(420px,42vw)] bg-[#f7f8f4] border-l border-[var(--card-border)] shadow-2xl flex flex-col animate-df-fade-up"
      >
        <div className="relative overflow-hidden shrink-0 border-b border-[var(--card-border)] bg-gradient-to-br from-[#e8f2e6] via-[#f4faf2] to-[#f7f8f4] px-5 pt-5 pb-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-14 h-14 rounded-2xl overflow-hidden border-2 border-white shadow-md bg-[#dce9d6] shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={SMRTI_AVATARS.greeting}
                  alt="Niva"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--sidebar)]">
                  Daily Life
                </p>
                <h2 className="font-display text-[22px] font-bold text-[var(--sidebar-end)] leading-tight truncate">
                  Niva
                </h2>
                <p className="text-[12px] text-[var(--foreground-muted)] mt-0.5 truncate">
                  {briefing?.greeting || `Ready when you are, ${userName}.`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void load()}
                disabled={loading}
                aria-label="Refresh"
                className="w-8 h-8 rounded-full bg-white/80 border border-[var(--card-border)] flex items-center justify-center text-[var(--sidebar-end)] hover:bg-white df-focus-ring cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="w-8 h-8 rounded-full bg-white/80 border border-[var(--card-border)] flex items-center justify-center text-[var(--sidebar-end)] hover:bg-white df-focus-ring cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <section className="grid grid-cols-3 gap-2">
            {[
              { label: "Open", value: openCount, tone: "text-[var(--sidebar-end)]" },
              { label: "Due today", value: dueCount, tone: "text-[var(--sidebar)]" },
              {
                label: "Overdue",
                value: overdueCount,
                tone: overdueCount > 0 ? "text-[var(--alert)]" : "text-[var(--sidebar-end)]",
              },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-2xl bg-white border border-[var(--card-border)] px-3 py-2.5 shadow-xs"
              >
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--foreground-subtle)]">
                  {s.label}
                </p>
                <p className={`text-[20px] font-bold leading-none mt-1 ${s.tone}`}>{s.value}</p>
              </div>
            ))}
          </section>

          {briefing?.taskNudge ? (
            <section className="rounded-2xl bg-white border border-[var(--card-border)] p-4 shadow-xs">
              <p className="text-[11px] font-bold text-[var(--sidebar)] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Today&apos;s nudge
              </p>
              <p className="text-[13px] text-[var(--sidebar-end)] mt-1.5 leading-snug font-medium">
                {briefing.taskNudge}
              </p>
              {briefing.methodTip ? (
                <p className="text-[12px] text-[var(--foreground-muted)] mt-2 leading-snug">
                  {briefing.methodTip}
                </p>
              ) : null}
            </section>
          ) : null}

          <section className="rounded-2xl bg-white border border-[var(--card-border)] p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-3">
              <p className="text-[11px] font-bold text-[var(--sidebar-end)] inline-flex items-center gap-1.5">
                <Lightbulb className="w-3.5 h-3.5 text-[var(--sidebar)]" />
                For you — recommendations
              </p>
              <button
                type="button"
                onClick={() => askNiva("Give me personalized recommendations to stay productive")}
                className="text-[11px] font-semibold text-[var(--sidebar)] hover:underline cursor-pointer"
              >
                Ask Niva
              </button>
            </div>

            {smartRecs.length > 0 ? (
              <ul className="space-y-2 mb-3">
                {smartRecs.map((rec) => (
                  <li key={rec.id}>
                    <button
                      type="button"
                      onClick={() => askNiva(rec.prompt)}
                      className="w-full text-left rounded-xl border border-[var(--card-border)] bg-[#f7faf6] hover:bg-[#eef5ec] px-3 py-2.5 cursor-pointer df-focus-ring transition-colors"
                    >
                      <p className="text-[11px] font-bold text-[var(--sidebar)]">
                        {rec.title}
                      </p>
                      <p className="text-[12px] text-[var(--sidebar-end)] mt-0.5 leading-snug line-clamp-2">
                        {rec.body}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[12px] text-[var(--foreground-muted)] mb-3">
                Personalized suggestions appear here from your day and open tasks.
              </p>
            )}

            <div className="grid grid-cols-2 gap-2">
              {QUICK_RECS.map((rec) => {
                const Icon = rec.icon;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => askNiva(rec.prompt)}
                    className={`rounded-2xl p-3 text-left min-h-[92px] flex flex-col gap-1.5 df-focus-ring cursor-pointer ${rec.className}`}
                  >
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center ${rec.iconWrap}`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-[12px] font-bold leading-snug">
                      {rec.title}
                    </span>
                    <span className="text-[10px] opacity-80 leading-snug">
                      {rec.blurb}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl bg-white border border-[var(--card-border)] p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-[var(--sidebar-end)] inline-flex items-center gap-1.5">
                <CalendarDays className="w-3.5 h-3.5 text-[var(--sidebar)]" />
                Suggested schedule
              </p>
              <button
                type="button"
                onClick={async () => {
                  setLoading(true);
                  try {
                    const res = await fetch("/api/niva/day/plan", {
                      method: "POST",
                      credentials: "include",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({}),
                    });
                    if (res.ok) {
                      const p = await res.json();
                      setPlan(p.plan || null);
                    }
                  } finally {
                    setLoading(false);
                  }
                }}
                className="text-[11px] font-semibold text-[var(--sidebar)] hover:underline cursor-pointer"
              >
                Rebuild
              </button>
            </div>
            {plan?.summary ? (
              <p className="text-[12px] text-[var(--foreground-muted)] mt-2">{plan.summary}</p>
            ) : (
              <p className="text-[12px] text-[var(--foreground-muted)] mt-2">
                Ask Niva to plan your day, or rebuild a schedule from your open tasks.
              </p>
            )}
            {blocks.length > 0 ? (
              <ul className="mt-3 space-y-1.5">
                {blocks.map((b, i) => (
                  <li
                    key={`${b.start}-${i}`}
                    className="flex items-start gap-2 text-[12px] text-[var(--sidebar-end)]"
                  >
                    <span className="font-semibold text-[var(--sidebar)] shrink-0 tabular-nums">
                      {b.start}–{b.end}
                    </span>
                    <span className="min-w-0">{b.title}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {plan?.learning_target?.topic ? (
              <p className="mt-3 text-[12px] text-[var(--foreground-muted)] inline-flex items-start gap-1.5">
                <BookOpen className="w-3.5 h-3.5 mt-0.5 text-[var(--sidebar)] shrink-0" />
                Learning: {plan.learning_target.duration_minutes}m — {plan.learning_target.topic}
              </p>
            ) : null}
          </section>

          {briefing?.newsBite ? (
            <section className="rounded-2xl border border-[#d5e4d1] bg-[#f4faf2] p-4">
              <p className="text-[11px] font-bold text-[var(--sidebar)]">From the web / tip</p>
              <p className="text-[12px] text-[var(--sidebar-end)] mt-1.5 leading-snug">
                {briefing.newsBite}
              </p>
            </section>
          ) : null}
        </div>

        <div className="shrink-0 border-t border-[var(--card-border)] bg-white px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate("smrti");
            }}
            className="w-full h-11 rounded-2xl bg-[var(--sidebar)] text-white text-[13px] font-bold inline-flex items-center justify-center gap-2 hover:bg-[var(--sidebar-end)] transition-colors cursor-pointer df-focus-ring"
          >
            Talk with Niva
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate("tasks");
            }}
            className="w-full h-10 rounded-2xl bg-[#e8f2e6] text-[var(--sidebar-end)] text-[12px] font-semibold inline-flex items-center justify-center gap-2 border border-[#cfe0cb] hover:bg-[#dce9d6] cursor-pointer df-focus-ring"
          >
            <ListTodo className="w-3.5 h-3.5" />
            Open tasks
          </button>
        </div>
      </aside>
    </div>,
    document.body,
  );
}
