"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  RefreshCw,
  Sparkles,
  ListTodo,
  Lightbulb,
  Newspaper,
  Send,
  CheckCircle2,
  MessageCircle,
  Plus,
  Pencil,
  ChevronRight,
  CalendarDays,
  Target,
  BarChart3,
  BookOpen,
  Bookmark,
  Paperclip,
  Brain,
} from "lucide-react";
import {
  SMRTI_AVATARS,
  SMRTI_POSES,
  SmrtiPose,
  preloadSmrtiAvatars,
} from "@/lib/smrtiAvatars";
import { useAuth } from "@/lib/auth";

type Briefing = {
  greeting?: string;
  taskNudge?: string;
  methodTip?: string;
  newsBite?: string;
  responsibilityFocus?: string;
  profile?: { user_name?: string; role?: string; location?: string };
  stats?: { openCount?: number; overdueCount?: number; dueTodayCount?: number };
  generatedBy?: string;
};

type ChatDraftTask = {
  title?: string;
  description?: string;
  category?: string;
  priority?: string;
  dueDate?: string | null;
};

type NivaSource = { title?: string; url?: string };
type NivaAction = { type?: string; label?: string; target_id?: number };

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  suggestedTask?: ChatDraftTask | null;
  tasksCreated?: string[];
  memoriesSaved?: string[];
  showQuickActions?: boolean;
  offerQuickActions?: boolean;
  responseType?: string;
  sources?: NivaSource[];
  actions?: NivaAction[];
  planData?: {
    summary?: string;
    time_blocks?: Array<{
      start?: string;
      end?: string;
      type?: string;
      title?: string;
    }>;
    learning_target?: { topic?: string; duration_minutes?: number };
  } | null;
  learningData?: {
    skill?: string;
    roadmap?: string[];
    completed?: string[];
  } | null;
  doubtData?: {
    offer_save?: boolean;
    practice_question?: string;
    used_search?: boolean;
    learning_payload?: Record<string, unknown>;
  } | null;
  weeklyData?: {
    tasksCompleted?: number;
    tasksOpen?: number;
    suggestion?: string;
    spending?: { expense_total?: number; currency?: string };
  } | null;
};

type MemoryRow = {
  id: number;
  title: string;
  content: string;
  category?: string;
  tags?: string[];
};

type SmrtiViewProps = {
  onNavigate?: (tab: string) => void;
  onOpenQuickAdd?: () => void;
  userName?: string;
};

const HERO_IMG = "/images/hero-hills.jpg";

const FALLBACK_NEWS = [
  {
    id: "n1",
    tag: "Tech",
    tagClass: "bg-emerald-100 text-emerald-800",
    title: "AI tools that speed up Python learning this week",
    blurb: "Pick one workflow and practice it for 20 minutes.",
    tone: "from-[#dce9d6] to-[#c5d9bc]",
  },
  {
    id: "n2",
    tag: "Business",
    tagClass: "bg-amber-100 text-amber-900",
    title: "India startup funding pulse — what to watch",
    blurb: "Scan headlines, then note one takeaway for your goals.",
    tone: "from-[#f3e4cf] to-[#e8d3b4]",
  },
  {
    id: "n3",
    tag: "Health",
    tagClass: "bg-sky-100 text-sky-900",
    title: "Focus better with short outdoor resets",
    blurb: "A 10-minute walk between deep-work blocks helps retention.",
    tone: "from-[#d7e8f0] to-[#c2d8e4]",
  },
];

const RECS = [
  {
    id: "plan",
    title: "Plan Your Week",
    icon: CalendarDays,
    prompt: "Help me plan my week and suggest what to focus on",
    className: "bg-[#e7f3e4] text-[#1f4d36]",
    iconWrap: "bg-[#cfe3cb]",
  },
  {
    id: "focus",
    title: "Focus on Key Goals",
    icon: Target,
    prompt: "What should I focus on today based on my open tasks?",
    className: "bg-[#fce8e6] text-[#7a2e28]",
    iconWrap: "bg-[#f5d0cb]",
  },
  {
    id: "track",
    title: "Track Your Progress",
    icon: BarChart3,
    prompt: "weekly review",
    className: "bg-[#e4f4f2] text-[#1d5c56]",
    iconWrap: "bg-[#c8e6e1]",
  },
  {
    id: "learn",
    title: "Learn Something New",
    icon: BookOpen,
    prompt: "Suggest one small Python or AI topic I can learn today",
    className: "bg-[#ece6f7] text-[#4b3580]",
    iconWrap: "bg-[#ddd0f2]",
  },
];

export default function SmrtiView({
  onNavigate,
  onOpenQuickAdd,
  userName = "You",
}: SmrtiViewProps) {
  const { user } = useAuth();
  const isSuperAdmin = Boolean(user?.isSuperAdmin);
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [loading, setLoading] = useState(true);
  const [reindexing, setReindexing] = useState(false);
  const [error, setError] = useState("");
  const [pose, setPose] = useState<SmrtiPose>("greeting");
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [addingTaskId, setAddingTaskId] = useState<string | null>(null);
  const [inputMode, setInputMode] = useState<"chat" | "capture">("chat");
  const [tellReply, setTellReply] = useState("");
  const [createdTaskTitle, setCreatedTaskTitle] = useState("");
  const [savedNews, setSavedNews] = useState<Record<string, boolean>>({});
  const [memoriesOpen, setMemoriesOpen] = useState(false);
  const [memories, setMemories] = useState<MemoryRow[]>([]);
  const [memoriesBusy, setMemoriesBusy] = useState(false);
  const [editingMemoryId, setEditingMemoryId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");

  const chatInputRef = useRef<HTMLTextAreaElement>(null);
  const chatThreadRef = useRef<HTMLDivElement>(null);
  const newsRef = useRef<HTMLElement>(null);
  const recsRef = useRef<HTMLElement>(null);

  const displayName =
    briefing?.profile?.user_name?.trim() || userName.trim() || "You";
  const userInitial = displayName.charAt(0).toUpperCase() || "Y";

  useEffect(() => {
    preloadSmrtiAvatars(SMRTI_POSES);
  }, []);

  const load = useCallback(async (refresh = false) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/assistant/briefing${refresh ? "?refresh=1" : ""}`,
        { credentials: "include" }
      );
      const data = await res.json();
      if (data.success) setBriefing(data.briefing);
      else setError(data.error || "Could not load Niva");
    } catch {
      setError("Could not reach Niva");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  // Pick up recommendation prompts from Niva Daily Life Dashboard
  useEffect(() => {
    let prompt = "";
    try {
      prompt = sessionStorage.getItem("niva_pending_prompt") || "";
      if (prompt) sessionStorage.removeItem("niva_pending_prompt");
    } catch {
      prompt = "";
    }
    if (!prompt) return;
    const t = window.setTimeout(() => {
      void sendChat(prompt);
    }, 400);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount for handoff
  }, []);

  useEffect(() => {
    const el = chatThreadRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [chatMessages, chatBusy]);

  const focusAsk = () => {
    setInputMode("chat");
    setPose("listening");
    requestAnimationFrame(() => chatInputRef.current?.focus());
  };

  const focusCapture = () => {
    setInputMode("capture");
    setPose("listening");
    setTellReply("");
    requestAnimationFrame(() => chatInputRef.current?.focus());
  };

  const scrollTo = (ref: React.RefObject<HTMLElement | null>) => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const sendChat = async (overrideText?: string) => {
    const text = (overrideText ?? chatInput).trim();
    if (!text || chatBusy) return;

    if (inputMode === "capture" && !overrideText) {
      await captureRemember(text);
      return;
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
    };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    setChatInput("");
    setInputMode("chat");
    setChatBusy(true);
    setPose("thinking");
    setError("");
    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: nextHistory.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setError(data.error || "Niva could not reply");
        setPose("explaining");
        return;
      }
      const createdTitles = Array.isArray(data.tasks)
        ? data.tasks.map((t: { title?: string }) => t.title).filter(Boolean)
        : [];
      const memoryTitles = Array.isArray(data.memoriesSaved)
        ? data.memoriesSaved
            .map((m: { title?: string }) => m.title)
            .filter(Boolean)
        : [];
      const responseType = String(data.response_type || data.responseType || "text");
      const sources = Array.isArray(data.sources) ? data.sources : [];
      const actions = Array.isArray(data.actions) ? data.actions : [];
      const planData =
        responseType === "daily_plan" && data.data && typeof data.data === "object"
          ? data.data
          : null;
      const learningData =
        (responseType === "learning_plan" || responseType === "learning_progress") &&
        data.data &&
        typeof data.data === "object"
          ? data.data
          : null;
      const doubtData =
        responseType === "doubt_answer" && data.data && typeof data.data === "object"
          ? data.data
          : null;
      const weeklyData =
        responseType === "weekly_review" && data.data && typeof data.data === "object"
          ? data.data
          : null;
      setChatMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: data.reply || data.response || "Okay.",
          suggestedTask: data.tasksCreated ? null : data.suggestedTask || null,
          tasksCreated: createdTitles,
          memoriesSaved: memoryTitles,
          offerQuickActions: Boolean(data.offerQuickActions) && !data.tasksCreated,
          responseType,
          sources,
          actions,
          planData,
          learningData,
          doubtData,
          weeklyData,
        },
      ]);
      setPose(
        data.tasksCreated || memoryTitles.length
          ? "completed"
          : "explaining"
      );
      if (data.tasksCreated) await load(true);
    } catch {
      setError("Could not reach Niva");
      setPose("explaining");
    } finally {
      setChatBusy(false);
    }
  };

  const captureRemember = async (text: string) => {
    setChatBusy(true);
    setPose("thinking");
    setTellReply("");
    setCreatedTaskTitle("");
    setError("");
    try {
      const res = await fetch("/api/assistant/capture", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const data = await res.json();
      if (data.success) {
        setTellReply(data.reply || "Saved.");
        const titles = Array.isArray(data.tasks)
          ? data.tasks.map((t: { title?: string }) => t.title).filter(Boolean)
          : data.task?.title
            ? [data.task.title]
            : [];
        setCreatedTaskTitle(
          titles.length > 1 ? titles.join(" · ") : titles[0] || ""
        );
        setChatInput("");
        setPose(titles.length > 1 ? "completed" : "success");
        setChatMessages((prev) => [
          ...prev,
          { id: `u-cap-${Date.now()}`, role: "user", content: text },
          {
            id: `a-cap-${Date.now()}`,
            role: "assistant",
            content: data.reply || "Saved to your tasks.",
            tasksCreated: titles,
          },
        ]);
        setInputMode("chat");
        await load(true);
      } else {
        setError(data.error || "Niva could not save that");
        setPose("explaining");
      }
    } catch {
      setError("Could not reach Niva");
      setPose("explaining");
    } finally {
      setChatBusy(false);
    }
  };

  const addSuggestedAsTask = async (msg: ChatMessage) => {
    if (!msg.suggestedTask?.title || chatBusy) return;
    setAddingTaskId(msg.id);
    setChatBusy(true);
    setPose("thinking");
    try {
      const history = chatMessages.map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "Add this as a task",
          history,
          createTask: true,
          draftTask: msg.suggestedTask,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setError(data.error || "Could not add task");
        setPose("explaining");
        return;
      }
      const titles = Array.isArray(data.tasks)
        ? data.tasks.map((t: { title?: string }) => t.title).filter(Boolean)
        : data.task?.title
          ? [data.task.title]
          : [];
      setChatMessages((prev) => [
        ...prev.map((m) =>
          m.id === msg.id
            ? { ...m, suggestedTask: null, showQuickActions: false }
            : m
        ),
        {
          id: `a-task-${Date.now()}`,
          role: "assistant",
          content: data.reply || `Added “${titles[0] || "task"}”.`,
          suggestedTask: null,
          tasksCreated: titles,
        },
      ]);
      setPose("completed");
      await load(true);
    } catch {
      setError("Could not add task");
      setPose("explaining");
    } finally {
      setChatBusy(false);
      setAddingTaskId(null);
    }
  };

  const reindex = async () => {
    setReindexing(true);
    try {
      await fetch("/api/assistant/reindex", {
        method: "POST",
        credentials: "include",
      });
      await load(true);
    } catch {
      setError("Reindex failed");
    } finally {
      setReindexing(false);
    }
  };

  const newsItems = [
    briefing?.newsBite
      ? {
          id: "brief-news",
          tag: "For you",
          tagClass: "bg-[#e6f0e3] text-[var(--sidebar)]",
          title: briefing.newsBite,
          blurb: "From Niva’s daily tip",
          tone: "from-[#e8f2e6] to-[#d5e6d0]",
        }
      : null,
    ...FALLBACK_NEWS,
  ].filter(Boolean) as typeof FALLBACK_NEWS;

  const chipClass =
    "h-10 px-3.5 rounded-full bg-white/90 border border-white/70 shadow-sm text-[12px] font-semibold text-[var(--sidebar-end)] inline-flex items-center gap-1.5 whitespace-nowrap df-focus-ring cursor-pointer hover:bg-white active:scale-[0.98] transition";

  return (
    <div className="space-y-4 sm:space-y-5 pb-8 md:pb-12 df-stagger">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-[22px] sm:rounded-[26px] min-h-[168px] sm:min-h-[196px] shadow-[0_10px_28px_rgba(22,55,42,0.10)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={HERO_IMG}
          alt=""
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#f4f7ef]/95 via-[#f4f7ef]/78 to-[#f4f7ef]/35" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#16372a]/18 via-transparent to-transparent" />

        <div className="relative z-[1] p-4 sm:p-6 flex flex-col gap-3.5 sm:gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="font-display text-[28px] sm:text-[34px] font-bold text-[var(--sidebar-end)] tracking-tight leading-none">
                  Niva
                </h1>
                <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#e6f0e3] text-[var(--sidebar)] border border-[#d3e4cd]">
                  <Sparkles className="w-3 h-3" />
                  AI Assistant
                </span>
              </div>
              <p className="text-[13px] sm:text-[14px] text-[var(--sidebar-end)]/80 font-medium mt-2 max-w-xl leading-snug">
                Your personal productivity partner — ask, plan, add tasks, get
                news, and smart recommendations.
              </p>
            </div>
            <button
              type="button"
              onClick={() => load(true)}
              className="h-9 w-9 sm:h-10 sm:w-auto sm:px-3 rounded-full bg-white/90 border border-white/80 text-[var(--sidebar-end)] flex items-center justify-center gap-1.5 shadow-sm df-focus-ring cursor-pointer shrink-0"
              aria-label="Refresh"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline text-[12px] font-semibold">
                Refresh
              </span>
            </button>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-0.5 -mx-1 px-1 scrollbar-none">
            <button
              type="button"
              className={chipClass}
              onClick={() => {
                if (onOpenQuickAdd) onOpenQuickAdd();
                else focusCapture();
              }}
            >
              <ListTodo className="w-3.5 h-3.5 text-[var(--sidebar)]" />
              Create Tasks
            </button>
            <button
              type="button"
              className={chipClass}
              onClick={() => scrollTo(newsRef)}
            >
              <Newspaper className="w-3.5 h-3.5 text-[var(--sidebar)]" />
              Get Latest News
            </button>
            <button
              type="button"
              className={chipClass}
              onClick={() => scrollTo(recsRef)}
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--sidebar)]" />
              Recommendations
            </button>
            <button type="button" className={chipClass} onClick={focusAsk}>
              <Pencil className="w-3.5 h-3.5 text-[var(--sidebar)]" />
              Ask Anything
            </button>
          </div>
        </div>
      </section>

      {error ? (
        <div className="rounded-[16px] px-4 py-3 text-[12px] text-[var(--alert)] font-semibold bg-white/90 border border-[var(--card-border)]">
          {error}
        </div>
      ) : null}

      {/* Chat + Quick actions */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.7fr)_minmax(260px,0.9fr)] gap-4 sm:gap-5">
        <section className="df-card rounded-[22px] sm:rounded-[24px] p-3.5 sm:p-5 flex flex-col min-h-[420px] sm:min-h-[480px]">
          <div className="flex items-center gap-2 mb-3 sm:mb-4">
            <MessageCircle className="w-4 h-4 text-[var(--sidebar)]" />
            <h2 className="text-[15px] sm:text-[16px] font-bold text-[var(--sidebar-end)] tracking-tight">
              Ask Niva
            </h2>
          </div>

          <div
            ref={chatThreadRef}
            className="flex-1 min-h-[240px] max-h-[46vh] sm:max-h-[420px] overflow-y-auto px-0.5 space-y-3.5"
          >
            {chatMessages.length === 0 ? (
              <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center px-4 py-8">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={SMRTI_AVATARS.greeting}
                  alt="Niva"
                  className="w-[88px] h-[88px] object-contain mb-3 drop-shadow-sm"
                />
                <p className="text-[13px] text-[var(--sidebar-end)] font-semibold">
                  {briefing?.greeting || "Hi — ask me anything."}
                </p>
                <p className="text-[12px] text-[var(--foreground-muted)] mt-1.5 max-w-sm leading-relaxed">
                  Ask a doubt or about your tasks. Say{" "}
                  <span className="font-semibold text-[var(--sidebar-end)]">
                    “remember this…”
                  </span>{" "}
                  / “keep in mind…” only when you want me to store a fact.
                </p>
              </div>
            ) : (
              chatMessages.map((m) => (
                <div
                  key={m.id}
                  className={`flex gap-2 ${
                    m.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  {m.role === "assistant" ? (
                    <div className="w-8 h-8 rounded-full overflow-hidden bg-[#e8f2e6] shrink-0 mt-0.5 border border-[#d3e4cd]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={SMRTI_AVATARS[pose] || SMRTI_AVATARS.explaining}
                        alt=""
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                  ) : null}

                  <div
                    className={`flex flex-col gap-1.5 max-w-[88%] sm:max-w-[78%] ${
                      m.role === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`rounded-[18px] px-3.5 py-2.5 text-[13px] leading-relaxed shadow-sm ${
                        m.role === "user"
                          ? "bg-[var(--sidebar)] text-white rounded-br-md"
                          : "bg-white border border-[var(--card-border)] text-[var(--sidebar-end)] rounded-bl-md"
                      }`}
                    >
                      {m.content}
                    </div>

                    {m.tasksCreated && m.tasksCreated.length > 0 ? (
                      <p className="text-[11px] text-[var(--primary)] font-semibold px-1">
                        Task{m.tasksCreated.length > 1 ? "s" : ""} added:{" "}
                        {m.tasksCreated.join(" · ")}
                      </p>
                    ) : null}
                    {m.memoriesSaved && m.memoriesSaved.length > 0 ? (
                      <span className="inline-flex items-center gap-1 w-fit max-w-full px-2 py-0.5 rounded-md bg-[#e8f2e6] border border-[#cfe0cb] text-[11px] font-semibold text-[var(--sidebar-end)]">
                        <Brain className="w-3 h-3 shrink-0" />
                        Remembered
                        {m.memoriesSaved.length === 1 && m.memoriesSaved[0].length <= 40
                          ? `: ${m.memoriesSaved[0]}`
                          : m.memoriesSaved.length > 1
                            ? ` (${m.memoriesSaved.length})`
                            : ""}
                      </span>
                    ) : null}

                    {m.role === "assistant" && m.weeklyData ? (
                      <div className="mt-1 rounded-xl border border-[#d5e4d2] bg-[#f4faf3] px-2.5 py-2 space-y-1">
                        <p className="text-[11px] font-bold text-[var(--sidebar-end)] inline-flex items-center gap-1">
                          <BarChart3 className="w-3.5 h-3.5" />
                          Weekly snapshot
                        </p>
                        <p className="text-[12px] text-[var(--ink)]">
                          Done {m.weeklyData.tasksCompleted ?? 0} · Open{" "}
                          {m.weeklyData.tasksOpen ?? 0}
                          {typeof m.weeklyData.spending?.expense_total === "number"
                            ? ` · Spend ${m.weeklyData.spending.currency || "₹"}${m.weeklyData.spending.expense_total}`
                            : ""}
                        </p>
                        {m.weeklyData.suggestion ? (
                          <p className="text-[11px] text-[var(--muted)]">
                            {m.weeklyData.suggestion}
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    {m.role === "assistant" && m.planData?.time_blocks?.length ? (
                      <div className="mt-1 rounded-xl border border-[#d5e4d1] bg-[#f4faf2] px-3 py-2 space-y-1">
                        <p className="text-[11px] font-bold text-[var(--sidebar-end)] inline-flex items-center gap-1">
                          <CalendarDays className="w-3.5 h-3.5" />
                          Today&apos;s plan
                        </p>
                        {m.planData.summary ? (
                          <p className="text-[11px] text-[var(--muted)]">{m.planData.summary}</p>
                        ) : null}
                        <ul className="space-y-0.5">
                          {m.planData.time_blocks.slice(0, 6).map((b, i) => (
                            <li key={i} className="text-[11px] text-[var(--foreground)]">
                              <span className="font-semibold text-[var(--sidebar)]">
                                {b.start}–{b.end}
                              </span>{" "}
                              {b.type === "break" ? "Break" : b.title}
                            </li>
                          ))}
                        </ul>
                        {m.planData.learning_target?.topic ? (
                          <p className="text-[11px] text-[var(--muted)]">
                            Learning: {m.planData.learning_target.duration_minutes}m —{" "}
                            {m.planData.learning_target.topic}
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    {m.role === "assistant" && m.learningData?.roadmap?.length ? (
                      <div className="mt-1 rounded-xl border border-[#d5e4d1] bg-[#f7faf6] px-3 py-2 space-y-1">
                        <p className="text-[11px] font-bold text-[var(--sidebar-end)] inline-flex items-center gap-1">
                          <BookOpen className="w-3.5 h-3.5" />
                          {m.learningData.skill || "Learning path"}
                        </p>
                        <ol className="list-decimal pl-4 space-y-0.5">
                          {m.learningData.roadmap.slice(0, 6).map((step, i) => (
                            <li key={i} className="text-[11px]">
                              {step}
                              {(m.learningData?.completed || []).includes(step) ? " ✓" : ""}
                            </li>
                          ))}
                        </ol>
                      </div>
                    ) : null}

                    {m.role === "assistant" && m.sources && m.sources.length > 0 ? (
                      <div className="mt-1 space-y-1">
                        <p className="text-[11px] font-bold text-[var(--muted)]">Sources</p>
                        {m.sources.slice(0, 4).map((s, i) => (
                          <a
                            key={i}
                            href={s.url}
                            target="_blank"
                            rel="noreferrer"
                            className="block text-[11px] text-[var(--sidebar)] underline-offset-2 hover:underline truncate"
                          >
                            {s.title || s.url}
                          </a>
                        ))}
                      </div>
                    ) : null}

                    {m.role === "assistant" &&
                    m.responseType === "doubt_answer" &&
                    m.doubtData?.practice_question ? (
                      <div className="mt-1 rounded-xl border border-[#d5e4d2] bg-[#f4faf3] px-2.5 py-2">
                        <p className="text-[11px] font-bold text-[var(--sidebar-end)]">
                          Practice
                        </p>
                        <p className="text-[12px] text-[var(--ink)] leading-snug">
                          {m.doubtData.practice_question}
                        </p>
                      </div>
                    ) : null}

                    {m.role === "assistant" && m.actions && m.actions.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {m.actions.map((a, i) => (
                          <button
                            key={i}
                            type="button"
                            disabled={chatBusy}
                            onClick={() => {
                              if (a.type === "open_task" && onNavigate) onNavigate("tasks");
                              if (a.type === "open_learning" && onNavigate) onNavigate("growth");
                              if (a.type === "open_finance" && onNavigate) onNavigate("finance");
                              if (a.type === "save_learning") {
                                void sendChat("save this to learning notes");
                              }
                            }}
                            className="h-8 px-2.5 rounded-full bg-[#e8f2e6] border border-[#cfe0cb] text-[11px] font-bold text-[var(--sidebar-end)] cursor-pointer df-focus-ring disabled:opacity-60"
                          >
                            {a.label || "Open"}
                          </button>
                        ))}
                      </div>
                    ) : null}

                    {m.role === "assistant" &&
                    (m.suggestedTask?.title || m.offerQuickActions) ? (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {m.suggestedTask?.title ? (
                          <button
                            type="button"
                            disabled={chatBusy}
                            onClick={() => addSuggestedAsTask(m)}
                            className="h-8 px-2.5 rounded-full bg-[#e8f2e6] border border-[#cfe0cb] text-[11px] font-bold text-[var(--sidebar-end)] inline-flex items-center gap-1 df-focus-ring cursor-pointer disabled:opacity-60"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            {addingTaskId === m.id
                              ? "Adding…"
                              : "Add a task"}
                          </button>
                        ) : null}
                        {m.offerQuickActions ? (
                          <>
                            <button
                              type="button"
                              disabled={chatBusy}
                              onClick={() =>
                                void sendChat(
                                  "Help me plan my week and suggest what to focus on"
                                )
                              }
                              className="h-8 px-2.5 rounded-full bg-white border border-[var(--card-border)] text-[11px] font-semibold text-[var(--sidebar-end)] inline-flex items-center gap-1 df-focus-ring cursor-pointer disabled:opacity-60"
                            >
                              <CalendarDays className="w-3.5 h-3.5" />
                              Plan my week
                            </button>
                            <button
                              type="button"
                              disabled={chatBusy}
                              onClick={() =>
                                void sendChat(
                                  "Give me personalized recommendations to stay productive"
                                )
                              }
                              className="h-8 px-2.5 rounded-full bg-white border border-[var(--card-border)] text-[11px] font-semibold text-[var(--sidebar-end)] inline-flex items-center gap-1 df-focus-ring cursor-pointer disabled:opacity-60"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              Give recommendations
                            </button>
                          </>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  {m.role === "user" ? (
                    <div className="w-8 h-8 rounded-full bg-[var(--sidebar)] text-white text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {userInitial}
                    </div>
                  ) : null}
                </div>
              ))
            )}

            {chatBusy && !addingTaskId ? (
              <p className="text-[11px] text-[var(--foreground-muted)] px-1 pl-10">
                Niva is thinking…
              </p>
            ) : null}
          </div>

          {tellReply ? (
            <div className="mt-3 rounded-2xl bg-[var(--accent-mint)] px-3.5 py-2.5 text-[12px] text-[var(--sidebar-end)] font-medium flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[var(--primary)] shrink-0 mt-0.5" />
              <div>
                <p>{tellReply}</p>
                {createdTaskTitle ? (
                  <p className="text-[11px] text-[var(--foreground-muted)] mt-0.5">
                    {createdTaskTitle.includes(" · ")
                      ? `Tasks: ${createdTaskTitle}`
                      : `Task: ${createdTaskTitle}`}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendChat();
            }}
            className="mt-3 sm:mt-4 flex items-end gap-2"
          >
            <div className="flex-1 min-w-0 relative">
              {inputMode === "capture" ? (
                <p className="absolute -top-5 left-1 text-[10px] font-bold uppercase tracking-wide text-[var(--sidebar)]">
                  Create task mode
                </p>
              ) : null}
              <textarea
                ref={chatInputRef}
                value={chatInput}
                onChange={(e) => {
                  setChatInput(e.target.value);
                  if (e.target.value) setPose("listening");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendChat();
                  }
                }}
                placeholder={
                  inputMode === "capture"
                    ? "Tell Niva what to remember as a task…"
                    : "Type a message to Niva..."
                }
                rows={1}
                className="w-full min-h-[48px] max-h-[120px] px-4 py-3 pr-10 rounded-[16px] bg-[var(--background)] border border-[var(--card-border)] text-[14px] sm:text-[13px] leading-relaxed outline-none focus:border-[var(--sidebar)] df-focus-ring resize-none"
              />
              <span className="absolute right-3 bottom-3 text-[var(--foreground-muted)] pointer-events-none">
                <Paperclip className="w-4 h-4" />
              </span>
            </div>
            <button
              type="submit"
              disabled={chatBusy || !chatInput.trim()}
              className="h-12 w-12 rounded-[16px] bg-[var(--sidebar)] text-white flex items-center justify-center df-focus-ring cursor-pointer disabled:opacity-60 shrink-0 shadow-[0_8px_18px_rgba(22,55,42,0.22)]"
              aria-label="Send"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>

        {/* Quick actions */}
        <aside className="flex flex-col gap-3">
          <p className="text-[13px] font-bold text-[var(--sidebar-end)] px-0.5 xl:hidden">
            Quick actions
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 xl:grid-cols-1 gap-3">
            <button
              type="button"
              onClick={() => {
                if (onOpenQuickAdd) onOpenQuickAdd();
                else focusCapture();
              }}
              className="df-card rounded-[18px] p-3.5 sm:p-4 text-left flex items-center gap-3 df-focus-ring cursor-pointer group"
            >
              <span className="w-11 h-11 rounded-2xl bg-[#e7f3e4] text-[var(--sidebar)] flex items-center justify-center shrink-0">
                <ListTodo className="w-5 h-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold text-[var(--sidebar-end)]">
                  Add Task
                </span>
                <span className="block text-[11px] text-[var(--foreground-muted)] leading-snug mt-0.5">
                  Create and manage your tasks instantly.
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-[var(--foreground-muted)] group-hover:text-[var(--sidebar)] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => scrollTo(newsRef)}
              className="df-card rounded-[18px] p-3.5 sm:p-4 text-left flex items-center gap-3 df-focus-ring cursor-pointer group"
            >
              <span className="w-11 h-11 rounded-2xl bg-[#f8e9d8] text-[#9a5b22] flex items-center justify-center shrink-0">
                <Newspaper className="w-5 h-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold text-[var(--sidebar-end)]">
                  New News
                </span>
                <span className="block text-[11px] text-[var(--foreground-muted)] leading-snug mt-0.5">
                  Latest updates, tech, and business highlights for you.
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-[var(--foreground-muted)] group-hover:text-[var(--sidebar)] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => scrollTo(recsRef)}
              className="df-card rounded-[18px] p-3.5 sm:p-4 text-left flex items-center gap-3 df-focus-ring cursor-pointer group"
            >
              <span className="w-11 h-11 rounded-2xl bg-[#ece6f7] text-[#5b3d8a] flex items-center justify-center shrink-0">
                <Lightbulb className="w-5 h-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold text-[var(--sidebar-end)]">
                  Recommendations
                </span>
                <span className="block text-[11px] text-[var(--foreground-muted)] leading-snug mt-0.5">
                  Personalized suggestions to stay productive and grow.
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-[var(--foreground-muted)] group-hover:text-[var(--sidebar)] shrink-0" />
            </button>
          </div>

          {briefing?.stats ? (
            <div className="hidden xl:block rounded-[18px] bg-[#f3f7f1] border border-[var(--card-border)] px-4 py-3 text-[11px] text-[var(--foreground-muted)] font-medium">
              Open {briefing.stats.openCount ?? 0} · Due today{" "}
              {briefing.stats.dueTodayCount ?? 0} · Overdue{" "}
              {briefing.stats.overdueCount ?? 0}
            </div>
          ) : null}
        </aside>
      </div>

      {/* News + Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        <section
          ref={newsRef}
          className="df-card rounded-[22px] p-4 sm:p-5 scroll-mt-20"
        >
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <h2 className="text-[15px] font-bold text-[var(--sidebar-end)] tracking-tight">
              Latest News
            </h2>
            <Newspaper className="w-4 h-4 text-[var(--sidebar)]" />
          </div>
          <ul className="space-y-3">
            {newsItems.slice(0, 3).map((item) => (
              <li
                key={item.id}
                className="flex gap-3 items-start rounded-[16px] p-2 -mx-1 hover:bg-[var(--accent-mint)]/60 transition-colors"
              >
                <div
                  className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${item.tone} shrink-0 border border-white/70`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${item.tagClass}`}
                    >
                      {item.tag}
                    </span>
                  </div>
                  <p className="text-[13px] font-semibold text-[var(--sidebar-end)] mt-1 leading-snug line-clamp-2">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-[var(--foreground-muted)] mt-0.5 line-clamp-1">
                    {item.blurb}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Save"
                  onClick={() =>
                    setSavedNews((prev) => ({
                      ...prev,
                      [item.id]: !prev[item.id],
                    }))
                  }
                  className="mt-1 p-1.5 rounded-lg text-[var(--foreground-muted)] hover:text-[var(--sidebar)] df-focus-ring cursor-pointer"
                >
                  <Bookmark
                    className={`w-4 h-4 ${
                      savedNews[item.id] ? "fill-[var(--sidebar)] text-[var(--sidebar)]" : ""
                    }`}
                  />
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section
          ref={recsRef}
          className="df-card rounded-[22px] p-4 sm:p-5 scroll-mt-20"
        >
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <h2 className="text-[15px] font-bold text-[var(--sidebar-end)] tracking-tight">
              For You — Recommendations
            </h2>
            <Sparkles className="w-4 h-4 text-[var(--sidebar)]" />
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {RECS.map((rec) => {
              const Icon = rec.icon;
              return (
                <button
                  key={rec.id}
                  type="button"
                  disabled={chatBusy}
                  onClick={() => {
                    focusAsk();
                    void sendChat(rec.prompt);
                  }}
                  className={`rounded-[18px] p-3.5 sm:p-4 text-left min-h-[108px] flex flex-col gap-2.5 df-focus-ring cursor-pointer disabled:opacity-60 ${rec.className}`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${rec.iconWrap}`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="text-[12px] sm:text-[13px] font-bold leading-snug">
                    {rec.title}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {briefing?.taskNudge || briefing?.methodTip || briefing?.responsibilityFocus ? (
        <section className="df-card rounded-[20px] p-4 sm:p-5 space-y-2.5">
          <h2 className="text-[14px] font-bold text-[var(--sidebar-end)]">
            Today from Niva
          </h2>
          {briefing.taskNudge ? (
            <p className="text-[13px] text-[var(--foreground)] leading-relaxed">
              <span className="font-semibold text-[var(--sidebar)]">Next: </span>
              {briefing.taskNudge}
            </p>
          ) : null}
          {briefing.responsibilityFocus ? (
            <p className="text-[12px] text-[var(--foreground-muted)] leading-relaxed">
              {briefing.responsibilityFocus}
            </p>
          ) : null}
          {briefing.methodTip ? (
            <p className="text-[12px] text-[var(--foreground-muted)] leading-relaxed">
              <span className="font-semibold text-[var(--sidebar-end)]">
                Method:{" "}
              </span>
              {briefing.methodTip}
            </p>
          ) : null}
        </section>
      ) : loading ? (
        <p className="text-center text-xs text-[var(--foreground-muted)] py-2">
          Niva is preparing your briefing…
        </p>
      ) : null}

      <div className="flex flex-col sm:flex-row gap-2 flex-wrap">
        <button
          type="button"
          onClick={async () => {
            const next = !memoriesOpen;
            setMemoriesOpen(next);
            if (!next) return;
            setMemoriesBusy(true);
            try {
              const res = await fetch("/api/niva/memories", { credentials: "include" });
              const data = await res.json();
              if (data.success && Array.isArray(data.memories)) {
                setMemories(data.memories);
              }
            } catch {
              /* ignore */
            } finally {
              setMemoriesBusy(false);
            }
          }}
          className="h-10 px-4 rounded-2xl border border-[var(--card-border)] bg-white/80 text-[12px] font-semibold text-[var(--sidebar-end)] df-focus-ring cursor-pointer inline-flex items-center gap-1.5"
        >
          <Brain className="w-3.5 h-3.5" />
          {memoriesOpen ? "Hide memories" : "My memories"}
        </button>
        {isSuperAdmin ? (
          <button
            type="button"
            onClick={reindex}
            disabled={reindexing}
            className="h-10 px-4 rounded-2xl border border-[var(--card-border)] bg-white/80 text-[12px] font-semibold text-[var(--sidebar-end)] df-focus-ring cursor-pointer disabled:opacity-60"
          >
            {reindexing ? "Updating memory…" : "Rebuild Niva memory"}
          </button>
        ) : null}
        {onNavigate ? (
          <button
            type="button"
            onClick={() => onNavigate("tasks")}
            className="h-10 px-4 rounded-2xl border border-[var(--card-border)] bg-white/80 text-[12px] font-semibold text-[var(--sidebar-end)] df-focus-ring cursor-pointer"
          >
            Open Tasks
          </button>
        ) : null}
      </div>

      {memoriesOpen ? (
        <section className="df-card rounded-[20px] p-4 space-y-2">
          <h2 className="text-[14px] font-bold text-[var(--sidebar-end)]">
            Saved memories
          </h2>
          <p className="text-[11px] text-[var(--muted)]">
            Facts and preferences Niva keeps — edit or archive anytime.
          </p>
          {memoriesBusy ? (
            <p className="text-xs text-[var(--muted)]">Loading…</p>
          ) : memories.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">
              Nothing saved yet. Say “remember this: …” in chat.
            </p>
          ) : (
            <ul className="space-y-2">
              {memories.map((mem) => (
                <li
                  key={mem.id}
                  className="rounded-xl border border-[#d5e4d2] bg-[#f7fbf6] px-3 py-2 space-y-1.5"
                >
                  {editingMemoryId === mem.id ? (
                    <>
                      <input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full h-8 px-2 rounded-lg border border-[var(--card-border)] text-[12px] df-focus-ring"
                      />
                      <textarea
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        rows={3}
                        className="w-full px-2 py-1.5 rounded-lg border border-[var(--card-border)] text-[12px] df-focus-ring resize-y"
                      />
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          className="h-7 px-2.5 rounded-md bg-[var(--sidebar)] text-white text-[11px] font-semibold cursor-pointer"
                          onClick={async () => {
                            try {
                              const res = await fetch("/api/niva/memories", {
                                method: "PATCH",
                                credentials: "include",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  id: mem.id,
                                  title: editTitle,
                                  content: editContent,
                                }),
                              });
                              const data = await res.json();
                              if (data.success && data.memory) {
                                setMemories((prev) =>
                                  prev.map((x) =>
                                    x.id === mem.id ? { ...x, ...data.memory } : x
                                  )
                                );
                                setEditingMemoryId(null);
                              }
                            } catch {
                              /* ignore */
                            }
                          }}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="h-7 px-2.5 rounded-md border border-[var(--card-border)] text-[11px] font-semibold cursor-pointer"
                          onClick={() => setEditingMemoryId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-[12px] font-semibold text-[var(--ink)]">
                        {mem.title}
                      </p>
                      <p className="text-[11px] text-[var(--muted)] line-clamp-2">
                        {mem.content}
                      </p>
                      <div className="flex gap-1.5 pt-0.5">
                        <button
                          type="button"
                          className="h-7 px-2 rounded-md border border-[var(--card-border)] text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                          onClick={() => {
                            setEditingMemoryId(mem.id);
                            setEditTitle(mem.title);
                            setEditContent(mem.content);
                          }}
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          className="h-7 px-2 rounded-md border border-[#e0cfcb] text-[11px] font-semibold text-[#7a2e28] cursor-pointer"
                          onClick={async () => {
                            try {
                              const res = await fetch(
                                `/api/niva/memories?id=${mem.id}`,
                                {
                                  method: "DELETE",
                                  credentials: "include",
                                }
                              );
                              const data = await res.json();
                              if (data.success) {
                                setMemories((prev) =>
                                  prev.filter((x) => x.id !== mem.id)
                                );
                              }
                            } catch {
                              /* ignore */
                            }
                          }}
                        >
                          Archive
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
