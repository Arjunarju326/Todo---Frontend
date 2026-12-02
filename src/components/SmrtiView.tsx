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
  Paperclip,
  Brain,
  ThumbsUp,
  ThumbsDown,
  DatabaseZap,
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
  /** The user message this reply answers + routing intent — used for 👍/👎 feedback. */
  userMessage?: string;
  intent?: string;
  feedback?: 1 | -1 | null;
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

type NivaInsight = { id: number; kind: string; text: string; importance: number };
type SyncResult = {
  dataSeen?: {
    tasksOpen?: number;
    tasksDone?: number;
    transactions?: number;
    memories?: number;
  };
  insights: NivaInsight[];
  learned: string[];
};
type LiveNewsItem = { title: string; blurb: string; url: string };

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

/** Client hard-stop so "Niva is thinking…" cannot lock the chat forever. */
const CHAT_REQUEST_TIMEOUT_MS = 75_000;

function isAbortError(err: unknown) {
  return (
    (err instanceof DOMException && err.name === "AbortError") ||
    (typeof err === "object" &&
      err !== null &&
      "name" in err &&
      (err as { name?: string }).name === "AbortError")
  );
}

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
  const [memoriesOpen, setMemoriesOpen] = useState(false);
  const [memories, setMemories] = useState<MemoryRow[]>([]);
  const [memoriesBusy, setMemoriesBusy] = useState(false);
  const [editingMemoryId, setEditingMemoryId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);
  const [liveNews, setLiveNews] = useState<LiveNewsItem[]>([]);
  const [newsLoading, setNewsLoading] = useState(false);
  const [correctionFor, setCorrectionFor] = useState<string | null>(null);
  const [correctionText, setCorrectionText] = useState("");

  const chatInputRef = useRef<HTMLTextAreaElement>(null);
  const chatThreadRef = useRef<HTMLDivElement>(null);
  const newsRef = useRef<HTMLElement>(null);
  const recsRef = useRef<HTMLElement>(null);
  const chatAbortRef = useRef<AbortController | null>(null);
  const chatTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chatAbortReasonRef = useRef<"timeout" | "cancel" | null>(null);

  const clearChatRequestGuards = useCallback(() => {
    if (chatTimeoutRef.current) {
      clearTimeout(chatTimeoutRef.current);
      chatTimeoutRef.current = null;
    }
  }, []);

  const cancelChatRequest = useCallback(() => {
    chatAbortReasonRef.current = "cancel";
    clearChatRequestGuards();
    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
      chatAbortRef.current = null;
    }
    setChatBusy(false);
    setAddingTaskId(null);
    setPose("explaining");
  }, [clearChatRequestGuards]);

  const beginChatRequest = useCallback(() => {
    clearChatRequestGuards();
    chatAbortReasonRef.current = null;
    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
    }
    const controller = new AbortController();
    chatAbortRef.current = controller;
    chatTimeoutRef.current = setTimeout(() => {
      chatAbortReasonRef.current = "timeout";
      controller.abort();
    }, CHAT_REQUEST_TIMEOUT_MS);
    return controller;
  }, [clearChatRequestGuards]);

  useEffect(() => {
    return () => {
      clearChatRequestGuards();
      chatAbortRef.current?.abort();
    };
  }, [clearChatRequestGuards]);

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

  // Live headlines for the "Latest News" card (real search, not canned text).
  const loadNews = useCallback(async () => {
    try {
      setNewsLoading(true);
      const res = await fetch("/api/niva/news", { credentials: "include" });
      const data = await res.json();
      if (data.success && Array.isArray(data.items)) {
        setLiveNews(data.items as LiveNewsItem[]);
      }
    } catch {
      /* keep fallback cards */
    } finally {
      setNewsLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadNews(), 0);
    return () => window.clearTimeout(t);
  }, [loadNews]);

  // Sync: let Niva read my Dayflow data, find patterns, and learn from the web.
  const runSync = async () => {
    if (syncing) return;
    setSyncing(true);
    setError("");
    setPose("thinking");
    try {
      const res = await fetch("/api/niva/sync", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!data.success) {
        setError(typeof data.error === "string" ? data.error : "Sync failed");
        setPose("explaining");
        return;
      }
      setSyncResult({
        dataSeen: data.dataSeen,
        insights: Array.isArray(data.insights) ? data.insights : [],
        learned: Array.isArray(data.learned?.learned) ? data.learned.learned : [],
      });
      setPose("completed");
    } catch {
      setError("Could not sync with Niva");
      setPose("explaining");
    } finally {
      setSyncing(false);
    }
  };

  // 👍 / 👎 — thumbs-down opens a correction box so Niva can avoid the mistake next time.
  const sendFeedback = async (msg: ChatMessage, rating: 1 | -1, correction = "") => {
    setChatMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, feedback: rating } : m))
    );
    setCorrectionFor(null);
    setCorrectionText("");
    try {
      await fetch("/api/niva/feedback", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating,
          message: msg.userMessage || "",
          reply: msg.content,
          correction,
          intent: msg.intent || "",
        }),
      });
    } catch {
      /* feedback is best-effort */
    }
  };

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
    const controller = beginChatRequest();
    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: text,
          history: nextHistory.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });
      let data: Record<string, unknown> = {};
      try {
        data = await res.json();
      } catch {
        throw new Error("bad_json");
      }
      if (!data.success) {
        setError(
          typeof data.error === "string" && data.error
            ? data.error
            : "Niva could not reply"
        );
        setPose("explaining");
        return;
      }
      const createdTitles = Array.isArray(data.tasks)
        ? data.tasks
            .map((t: { title?: string }) => t.title)
            .filter((t): t is string => Boolean(t))
        : [];
      const memoryTitles = Array.isArray(data.memoriesSaved)
        ? data.memoriesSaved
            .map((m: { title?: string }) => m.title)
            .filter((t): t is string => Boolean(t))
        : [];
      const responseType = String(data.response_type || data.responseType || "text");
      const sources = (Array.isArray(data.sources) ? data.sources : []) as NivaSource[];
      const actions = (Array.isArray(data.actions) ? data.actions : []) as NivaAction[];
      const planData =
        responseType === "daily_plan" && data.data && typeof data.data === "object"
          ? (data.data as ChatMessage["planData"])
          : null;
      const learningData =
        (responseType === "learning_plan" || responseType === "learning_progress") &&
        data.data &&
        typeof data.data === "object"
          ? (data.data as ChatMessage["learningData"])
          : null;
      const doubtData =
        responseType === "doubt_answer" && data.data && typeof data.data === "object"
          ? (data.data as ChatMessage["doubtData"])
          : null;
      const weeklyData =
        responseType === "weekly_review" && data.data && typeof data.data === "object"
          ? (data.data as ChatMessage["weeklyData"])
          : null;
      const suggestedTask =
        data.tasksCreated
          ? null
          : data.suggestedTask && typeof data.suggestedTask === "object"
            ? (data.suggestedTask as ChatDraftTask)
            : null;
      setChatMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content:
            (typeof data.reply === "string" && data.reply) ||
            (typeof data.response === "string" && data.response) ||
            "Okay.",
          suggestedTask,
          tasksCreated: createdTitles,
          memoriesSaved: memoryTitles,
          offerQuickActions: Boolean(data.offerQuickActions) && !data.tasksCreated,
          userMessage: text,
          intent: typeof data.intent === "string" ? data.intent : "",
          feedback: null,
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
      // Don't hold the chat lock while refreshing briefing
      if (data.tasksCreated) void load(true);
    } catch (err) {
      if (isAbortError(err)) {
        setError(
          chatAbortReasonRef.current === "cancel"
            ? "Reply cancelled. You can send again."
            : "Niva took too long to reply. Try again."
        );
      } else {
        setError("Could not reach Niva");
      }
      setPose("explaining");
    } finally {
      clearChatRequestGuards();
      if (chatAbortRef.current === controller) {
        chatAbortRef.current = null;
      }
      chatAbortReasonRef.current = null;
      setChatBusy(false);
    }
  };

  const askNews = () => {
    focusAsk();
    void sendChat("What's today's news?");
  };

  const captureRemember = async (text: string) => {
    setChatBusy(true);
    setPose("thinking");
    setTellReply("");
    setCreatedTaskTitle("");
    setError("");
    const controller = beginChatRequest();
    try {
      const res = await fetch("/api/assistant/capture", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ message: text }),
      });
      let data: Record<string, unknown> = {};
      try {
        data = await res.json();
      } catch {
        throw new Error("bad_json");
      }
      if (data.success) {
        setTellReply(
          typeof data.reply === "string" && data.reply ? data.reply : "Saved."
        );
        const titles: string[] = Array.isArray(data.tasks)
          ? data.tasks
              .map((t: { title?: string }) => t.title)
              .filter((t): t is string => Boolean(t))
          : data.task &&
              typeof data.task === "object" &&
              data.task !== null &&
              "title" in data.task &&
              typeof (data.task as { title?: unknown }).title === "string"
            ? [(data.task as { title: string }).title]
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
            content:
              (typeof data.reply === "string" && data.reply) ||
              "Saved to your tasks.",
            tasksCreated: titles,
          },
        ]);
        setInputMode("chat");
        void load(true);
      } else {
        setError(
          typeof data.error === "string" && data.error
            ? data.error
            : "Niva could not save that"
        );
        setPose("explaining");
      }
    } catch (err) {
      if (isAbortError(err)) {
        setError(
          chatAbortReasonRef.current === "cancel"
            ? "Save cancelled. You can try again."
            : "Niva took too long to save that. Try again."
        );
      } else {
        setError("Could not reach Niva");
      }
      setPose("explaining");
    } finally {
      clearChatRequestGuards();
      if (chatAbortRef.current === controller) {
        chatAbortRef.current = null;
      }
      chatAbortReasonRef.current = null;
      setChatBusy(false);
    }
  };

  const addSuggestedAsTask = async (msg: ChatMessage) => {
    if (!msg.suggestedTask?.title || chatBusy) return;
    setAddingTaskId(msg.id);
    setChatBusy(true);
    setPose("thinking");
    setError("");
    const controller = beginChatRequest();
    try {
      const history = chatMessages.map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: "Add this as a task",
          history,
          createTask: true,
          draftTask: msg.suggestedTask,
        }),
      });
      let data: Record<string, unknown> = {};
      try {
        data = await res.json();
      } catch {
        throw new Error("bad_json");
      }
      if (!data.success) {
        setError(
          typeof data.error === "string" && data.error
            ? data.error
            : "Could not add task"
        );
        setPose("explaining");
        return;
      }
      const titles: string[] = Array.isArray(data.tasks)
        ? data.tasks
            .map((t: { title?: string }) => t.title)
            .filter((t): t is string => Boolean(t))
        : data.task &&
            typeof data.task === "object" &&
            data.task !== null &&
            "title" in data.task &&
            typeof (data.task as { title?: unknown }).title === "string"
          ? [(data.task as { title: string }).title]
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
          content:
            (typeof data.reply === "string" && data.reply) ||
            `Added “${titles[0] || "task"}”.`,
          suggestedTask: null,
          tasksCreated: titles,
        },
      ]);
      setPose("completed");
      void load(true);
    } catch (err) {
      if (isAbortError(err)) {
        setError(
          chatAbortReasonRef.current === "cancel"
            ? "Task add cancelled. You can try again."
            : "Niva took too long to add that task. Try again."
        );
      } else {
        setError("Could not add task");
      }
      setPose("explaining");
    } finally {
      clearChatRequestGuards();
      if (chatAbortRef.current === controller) {
        chatAbortRef.current = null;
      }
      chatAbortReasonRef.current = null;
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
              disabled={chatBusy}
              onClick={askNews}
            >
              <Newspaper className="w-3.5 h-3.5 text-[var(--sidebar)]" />
              Get Latest News
            </button>
            <button
              type="button"
              className={chipClass}
              disabled={syncing}
              onClick={() => void runSync()}
            >
              <DatabaseZap
                className={`w-3.5 h-3.5 text-[var(--sidebar)] ${syncing ? "animate-pulse" : ""}`}
              />
              {syncing ? "Syncing…" : "Sync my data"}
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

                    {m.role === "assistant" && m.userMessage ? (
                      <div className="flex flex-col gap-1.5 pt-0.5">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label="Good answer"
                            aria-pressed={m.feedback === 1}
                            disabled={m.feedback != null}
                            onClick={() => void sendFeedback(m, 1)}
                            className={`h-7 w-7 rounded-full border flex items-center justify-center df-focus-ring cursor-pointer disabled:cursor-default ${
                              m.feedback === 1
                                ? "bg-[#e8f2e6] border-[#cfe0cb] text-[var(--sidebar)]"
                                : "bg-white border-[var(--card-border)] text-[var(--foreground-muted)] hover:text-[var(--sidebar)] disabled:opacity-40"
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Bad answer"
                            aria-pressed={m.feedback === -1}
                            disabled={m.feedback != null}
                            onClick={() => {
                              setCorrectionFor(m.id);
                              setCorrectionText("");
                            }}
                            className={`h-7 w-7 rounded-full border flex items-center justify-center df-focus-ring cursor-pointer disabled:cursor-default ${
                              m.feedback === -1
                                ? "bg-[#fce8e6] border-[#f0cfcb] text-[#7a2e28]"
                                : "bg-white border-[var(--card-border)] text-[var(--foreground-muted)] hover:text-[#7a2e28] disabled:opacity-40"
                            }`}
                          >
                            <ThumbsDown className="w-3.5 h-3.5" />
                          </button>
                          {m.feedback != null ? (
                            <span className="text-[10px] text-[var(--foreground-muted)] pl-1">
                              Thanks — Niva will learn from this.
                            </span>
                          ) : null}
                        </div>
                        {correctionFor === m.id ? (
                          <div className="rounded-xl border border-[#f0cfcb] bg-[#fff7f6] p-2 space-y-1.5 w-[min(320px,100%)]">
                            <label
                              htmlFor={`fix-${m.id}`}
                              className="text-[11px] font-semibold text-[#7a2e28]"
                            >
                              What should Niva have said? (optional)
                            </label>
                            <textarea
                              id={`fix-${m.id}`}
                              value={correctionText}
                              onChange={(e) => setCorrectionText(e.target.value)}
                              rows={2}
                              className="w-full px-2 py-1.5 rounded-lg border border-[var(--card-border)] text-[12px] df-focus-ring resize-y bg-white"
                            />
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => void sendFeedback(m, -1, correctionText.trim())}
                                className="h-7 px-2.5 rounded-md bg-[var(--sidebar)] text-white text-[11px] font-semibold cursor-pointer df-focus-ring"
                              >
                                Send
                              </button>
                              <button
                                type="button"
                                onClick={() => setCorrectionFor(null)}
                                className="h-7 px-2.5 rounded-md border border-[var(--card-border)] text-[11px] font-semibold cursor-pointer df-focus-ring bg-white"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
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
              <div className="flex items-center gap-3 px-1 pl-10">
                <p className="text-[11px] text-[var(--foreground-muted)]">
                  Niva is thinking…
                </p>
                <button
                  type="button"
                  onClick={() => cancelChatRequest()}
                  className="text-[11px] font-semibold text-[var(--sidebar)] underline-offset-2 hover:underline cursor-pointer df-focus-ring rounded"
                >
                  Cancel
                </button>
              </div>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-3">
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
              disabled={chatBusy}
              onClick={askNews}
              className="df-card rounded-[18px] p-3.5 sm:p-4 text-left flex items-center gap-3 df-focus-ring cursor-pointer group disabled:opacity-60"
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

            <button
              type="button"
              disabled={syncing}
              onClick={() => void runSync()}
              className="df-card rounded-[18px] p-3.5 sm:p-4 text-left flex items-center gap-3 df-focus-ring cursor-pointer group disabled:opacity-60"
            >
              <span className="w-11 h-11 rounded-2xl bg-[#dff1ee] text-[#1d5c56] flex items-center justify-center shrink-0">
                <DatabaseZap className={`w-5 h-5 ${syncing ? "animate-pulse" : ""}`} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-bold text-[var(--sidebar-end)]">
                  {syncing ? "Syncing your data…" : "Sync my data"}
                </span>
                <span className="block text-[11px] text-[var(--foreground-muted)] leading-snug mt-0.5">
                  Niva reads your tasks &amp; money, spots patterns, and learns.
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-[var(--foreground-muted)] group-hover:text-[var(--sidebar)] shrink-0" />
            </button>
          </div>

          {syncResult ? (
            <div className="rounded-[18px] bg-[#f4faf3] border border-[#d5e4d2] px-4 py-3 space-y-2">
              <p className="text-[12px] font-bold text-[var(--sidebar-end)] inline-flex items-center gap-1.5">
                <DatabaseZap className="w-3.5 h-3.5" />
                What Niva sees
              </p>
              {syncResult.dataSeen ? (
                <p className="text-[11px] text-[var(--foreground-muted)]">
                  Read {syncResult.dataSeen.tasksOpen ?? 0} open /{" "}
                  {syncResult.dataSeen.tasksDone ?? 0} done tasks ·{" "}
                  {syncResult.dataSeen.transactions ?? 0} transactions ·{" "}
                  {syncResult.dataSeen.memories ?? 0} memories
                </p>
              ) : null}
              {syncResult.insights.length ? (
                <ul className="space-y-1.5">
                  {syncResult.insights.slice(0, 5).map((i) => (
                    <li
                      key={i.id}
                      className="text-[12px] text-[var(--ink)] leading-snug"
                    >
                      • {i.text}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11px] text-[var(--foreground-muted)]">
                  No clear patterns yet — add tasks with deadlines and a few
                  expenses, then sync again.
                </p>
              )}
              {syncResult.learned.length ? (
                <p className="text-[11px] text-[var(--sidebar)] font-semibold">
                  Just learned: {syncResult.learned.join(" · ")}
                </p>
              ) : null}
              <button
                type="button"
                disabled={chatBusy}
                onClick={() => {
                  focusAsk();
                  void sendChat("What are my habits and patterns?");
                }}
                className="h-8 px-3 rounded-full bg-white border border-[var(--card-border)] text-[11px] font-semibold text-[var(--sidebar-end)] df-focus-ring cursor-pointer disabled:opacity-60"
              >
                Ask Niva about my habits
              </button>
            </div>
          ) : null}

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
              {liveNews.length > 0 ? (
                <span className="ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#e6f0e3] text-[var(--sidebar)] align-middle">
                  Live
                </span>
              ) : null}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Refresh news"
                disabled={newsLoading}
                onClick={() => void loadNews()}
                className="p-1.5 rounded-lg text-[var(--foreground-muted)] hover:text-[var(--sidebar)] df-focus-ring cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${newsLoading ? "animate-spin" : ""}`}
                />
              </button>
              <Newspaper className="w-4 h-4 text-[var(--sidebar)]" />
            </div>
          </div>
          {liveNews.length > 0 ? (
            <ul className="space-y-3">
              {liveNews.slice(0, 4).map((item, idx) => (
                <li key={`${item.url}-${idx}`}>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-[16px] p-2 -mx-1 hover:bg-[var(--accent-mint)]/60 transition-colors df-focus-ring"
                  >
                    <p className="text-[13px] font-semibold text-[var(--sidebar-end)] leading-snug line-clamp-2">
                      {item.title}
                    </p>
                    {item.blurb ? (
                      <p className="text-[11px] text-[var(--foreground-muted)] mt-0.5 line-clamp-2">
                        {item.blurb}
                      </p>
                    ) : null}
                    <p className="text-[10px] text-[var(--sidebar)] mt-0.5 truncate">
                      {(() => {
                        try {
                          return new URL(item.url).hostname.replace(/^www\./, "");
                        } catch {
                          return item.url;
                        }
                      })()}
                    </p>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[11px] text-[var(--foreground-muted)]">
              {newsLoading
                ? "Fetching live headlines…"
                : "No live headlines right now. Ask Niva “today’s news” to fetch them."}
            </p>
          )}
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
