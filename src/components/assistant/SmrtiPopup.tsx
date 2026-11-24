"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X, Sparkles, ArrowRight, Send, CheckCircle2 } from "lucide-react";
import {
  SMRTI_AVATARS,
  SmrtiPose,
  preloadSmrtiAvatars,
  smrtiPoseFromMood,
} from "@/lib/smrtiAvatars";

type Briefing = {
  greeting?: string;
  taskNudge?: string;
  methodTip?: string;
  newsBite?: string;
  responsibilityFocus?: string;
  avatarMood?: string;
  assistantName?: string;
  profile?: { user_name?: string };
};

const STORAGE_KEY = "dayflow.smrti.popup.date";

type SmrtiPopupProps = {
  enabled?: boolean;
  userName?: string;
  onNavigate?: (tab: string) => void;
};

function CornerFlourish({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      aria-hidden
      fill="none"
    >
      <path
        d="M8 40c2-14 10-24 26-28"
        stroke="#d4a017"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M14 40c1.5-10 7-17 18-20"
        stroke="#e8c547"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.85"
      />
      <circle cx="36" cy="10" r="2.2" fill="#e8c547" />
      <circle cx="30" cy="16" r="1.4" fill="#d4a017" />
    </svg>
  );
}

function SparkLines({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 28"
      className={className}
      aria-hidden
      fill="none"
    >
      <path d="M4 22 L10 8" stroke="#e8c547" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M14 24 L18 6" stroke="#f0d35a" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M22 22 L30 10" stroke="#e8c547" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export default function SmrtiPopup({
  enabled = true,
  userName,
  onNavigate,
}: SmrtiPopupProps) {
  const [open, setOpen] = useState(false);
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [pose, setPose] = useState<SmrtiPose>("winking");
  const [tell, setTell] = useState("");
  const [telling, setTelling] = useState(false);
  const [reply, setReply] = useState("");
  const [showTell, setShowTell] = useState(false);
  const [avatarReady, setAvatarReady] = useState(false);

  useEffect(() => {
    setAvatarReady(false);
  }, [pose]);

  useEffect(() => {
    if (!enabled) return;
    preloadSmrtiAvatars();
    const today = new Date().toISOString().slice(0, 10);
    try {
      if (localStorage.getItem(STORAGE_KEY) === today) return;
    } catch {
      /* ignore */
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setPose("thinking");
      try {
        const res = await fetch("/api/assistant/briefing", {
          credentials: "include",
        });
        const data = await res.json();
        if (cancelled) return;
        if (data.success && data.briefing) {
          setBriefing(data.briefing);
          setPose(smrtiPoseFromMood(data.briefing.avatarMood) || "winking");
          setOpen(true);
        }
      } catch {
        /* silent */
      }
    }, 700);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [enabled]);

  const dismiss = () => {
    setOpen(false);
    try {
      localStorage.setItem(
        STORAGE_KEY,
        new Date().toISOString().slice(0, 10)
      );
    } catch {
      /* ignore */
    }
  };

  const start = () => {
    onNavigate?.("tasks");
    dismiss();
  };

  const displayName =
    briefing?.profile?.user_name || userName || "there";

  const headline = useMemo(
    () => `HEY ${displayName.toUpperCase()}!`,
    [displayName]
  );

  const body =
    briefing?.methodTip ||
    "Niva here, ready to help you flow through your day with clarity.";

  const tellSmrti = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!tell.trim() || telling) return;
    setTelling(true);
    setPose("thinking");
    setReply("");
    try {
      const res = await fetch("/api/assistant/capture", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: tell.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        const titles = Array.isArray(data.tasks)
          ? data.tasks.map((t: { title?: string }) => t.title).filter(Boolean)
          : data.task?.title
            ? [data.task.title]
            : [];
        setReply(
          data.reply ||
            (titles.length > 1
              ? `Saved ${titles.length} tasks: ${titles.join("; ")}`
              : `Saved “${titles[0] || "task"}”.`)
        );
        setTell("");
        setPose("completed");
      } else {
        setReply(data.error || "Could not save that.");
        setPose("explaining");
      }
    } catch {
      setReply("Could not reach Niva.");
      setPose("explaining");
    } finally {
      setTelling(false);
    }
  };

  if (!open || !briefing) return null;

  const avatarSrc = SMRTI_AVATARS[pose] || SMRTI_AVATARS.default;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-3 sm:p-6 pointer-events-auto"
      role="dialog"
      aria-label="Niva assistant"
    >
      <button
        type="button"
        className="absolute inset-0 bg-[#0f241c]/45 backdrop-blur-[4px]"
        aria-label="Dismiss Niva"
        onClick={dismiss}
      />

      <div
        className="relative w-full max-w-[720px] animate-df-smrti-in pb-[calc(4.25rem+env(safe-area-inset-bottom))] sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Desktop: character left of bubble; Mobile: character above */}
        <div className="relative flex flex-col sm:flex-row sm:items-end sm:justify-center gap-0">
          {/* Avatar */}
          <div className="relative z-[2] flex justify-center sm:justify-end sm:w-[42%] sm:-mr-6 md:-mr-8 pointer-events-none select-none min-h-[168px] sm:min-h-[300px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={pose}
              src={avatarSrc}
              alt={`Niva ${pose}`}
              width={400}
              height={720}
              decoding="async"
              fetchPriority="high"
              onLoad={() => setAvatarReady(true)}
              className={`h-[168px] sm:h-[300px] md:h-[340px] w-auto object-contain object-bottom drop-shadow-[0_18px_28px_rgba(15,36,28,0.35)] animate-df-smrti-bob bg-transparent transition-opacity duration-200 ${
                avatarReady ? "opacity-100" : "opacity-0"
              }`}
              draggable={false}
            />
          </div>

          {/* Speech bubble */}
          <div className="relative z-[1] w-full sm:w-[62%] sm:mb-6">
            {/* Tail — desktop points left toward avatar */}
            <div
              className="hidden sm:block absolute -left-[14px] top-[28%] w-0 h-0 border-y-[14px] border-y-transparent border-r-[16px] border-r-[#1f4a38]"
              aria-hidden
            />
            <div
              className="hidden sm:block absolute -left-[10px] top-[calc(28%+2px)] w-0 h-0 border-y-[12px] border-y-transparent border-r-[13px] border-r-[#f7f3e8]"
              aria-hidden
            />
            {/* Tail — mobile points up toward avatar */}
            <div
              className="sm:hidden absolute left-1/2 -top-[12px] -translate-x-1/2 w-0 h-0 border-x-[12px] border-x-transparent border-b-[14px] border-b-[#1f4a38]"
              aria-hidden
            />
            <div
              className="sm:hidden absolute left-1/2 -top-[8px] -translate-x-1/2 w-0 h-0 border-x-[10px] border-x-transparent border-b-[11px] border-b-[#f7f3e8]"
              aria-hidden
            />

            <div className="relative rounded-[28px] border-[3px] border-[#1f4a38] bg-[#f7f3e8] shadow-[0_22px_50px_rgba(15,36,28,0.32)] px-5 pt-5 pb-5 sm:px-7 sm:pt-6 sm:pb-6">
              <CornerFlourish className="absolute left-2 top-2 w-9 h-9 opacity-90" />
              <CornerFlourish className="absolute right-2 top-2 w-9 h-9 opacity-90 -scale-x-100" />
              <CornerFlourish className="absolute left-2 bottom-2 w-9 h-9 opacity-90 -scale-y-100" />
              <CornerFlourish className="absolute right-2 bottom-2 w-9 h-9 opacity-90 -scale-x-100 -scale-y-100" />

              <button
                type="button"
                onClick={dismiss}
                aria-label="Close"
                className="absolute right-3 top-3 w-8 h-8 rounded-full text-[#1f4a38]/70 hover:bg-[#1f4a38]/8 flex items-center justify-center df-focus-ring cursor-pointer z-[2]"
              >
                <X className="w-4 h-4" strokeWidth={2.5} />
              </button>

              <div className="relative z-[1] flex flex-col items-center text-center">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#1f4a38]/25 bg-white/70 px-3 py-1 shadow-sm">
                  <Sparkles className="w-3.5 h-3.5 text-[#d4a017]" />
                  <span className="text-[11px] sm:text-[12px] font-extrabold tracking-wide text-[#1f4a38]">
                    NIVA
                  </span>
                  <span className="text-[11px] sm:text-[12px] font-semibold text-[#1f4a38]/75">
                    - Your AI Assistant
                  </span>
                </div>

                <div className="mt-4 sm:mt-5 flex items-start justify-center gap-1.5">
                  <h2 className="text-[28px] sm:text-[34px] font-black tracking-tight text-[#1f4a38] leading-none uppercase">
                    {headline}
                  </h2>
                  <SparkLines className="w-7 h-6 sm:w-9 sm:h-7 mt-0.5 shrink-0" />
                </div>

                <p className="mt-3 max-w-[34ch] text-[13px] sm:text-[15px] font-medium text-[#3d5c4d] leading-relaxed">
                  {body}
                </p>

                {briefing.taskNudge ? (
                  <p className="mt-2.5 max-w-[36ch] text-[12px] text-[#1f4a38]/80 font-medium leading-relaxed line-clamp-2">
                    {briefing.taskNudge}
                  </p>
                ) : null}

                <button
                  type="button"
                  onClick={start}
                  className="mt-5 sm:mt-6 h-11 sm:h-12 px-6 sm:px-8 rounded-full bg-[#1f4a38] text-white text-[13px] sm:text-[14px] font-bold tracking-wide inline-flex items-center gap-2 hover:bg-[#16372a] df-focus-ring cursor-pointer shadow-[0_8px_20px_rgba(31,74,56,0.35)]"
                >
                  Let&apos;s Get Started
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowTell((v) => !v);
                    setPose(showTell ? "winking" : "listening");
                  }}
                  className="mt-3 text-[11px] font-semibold text-[#1f4a38]/70 hover:text-[#1f4a38] underline-offset-2 hover:underline cursor-pointer df-focus-ring rounded"
                >
                  {showTell ? "Hide remember box" : "Tell Niva something to remember"}
                </button>

                {showTell ? (
                  <form onSubmit={tellSmrti} className="mt-3 w-full max-w-[320px]">
                    <div className="flex items-center gap-2 rounded-full border border-[#1f4a38]/25 bg-white/80 pl-3 pr-1.5 py-1.5 focus-within:border-[#1f4a38] focus-within:ring-2 focus-within:ring-[#1f4a38]/20">
                      <Sparkles className="w-3.5 h-3.5 text-[#d4a017] shrink-0" />
                      <input
                        type="text"
                        value={tell}
                        onChange={(e) => setTell(e.target.value)}
                        onFocus={() => setPose("listening")}
                        placeholder="Remind me…"
                        className="flex-1 min-w-0 bg-transparent text-[12px] outline-none text-[#1f4a38] placeholder:text-[#1f4a38]/40"
                      />
                      <button
                        type="submit"
                        disabled={telling || !tell.trim()}
                        aria-label="Send to Niva"
                        className="w-8 h-8 rounded-full bg-[#1f4a38] text-white flex items-center justify-center shrink-0 df-focus-ring cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {reply ? (
                      <p className="mt-2 text-[11px] text-[#1f4a38] font-medium flex items-start gap-1.5 justify-center text-left">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#2d7a4f] shrink-0 mt-0.5" />
                        {reply}
                      </p>
                    ) : null}
                  </form>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
