"use client";

import React, { useEffect, useRef, useState } from "react";
import type { Workspace } from "./useWorkspace";
import type { AppId } from "./pcShared";
import {
  CHAT_REQUEST_TIMEOUT_MS,
  archiveMemory,
  fetchBriefing,
  fetchDayPlan,
  fetchMemories,
  isAbortError,
  parseAssistantReply,
  patchMemory,
  postFeedback,
  readAssistantJson,
  type NivaBriefing,
  type NivaMemory,
  type NivaPlanData,
  type ParsedAssistantReply,
} from "@/lib/nivaChat";
import { preloadSmrtiAvatars, SMRTI_AVATARS, type SmrtiPose } from "@/lib/smrtiAvatars";

type NivaMessage = ParsedAssistantReply & {
  id: string;
  role: "user" | "assistant";
};

type Props = {
  ws: Workspace;
  query: string;
  expanded?: boolean;
  onToggleSize?: () => void;
  onOpenApp?: (id: AppId) => void;
  focus?: { token: number; kind: string; question?: string } | null;
};

const session: { messages: NivaMessage[] } = { messages: [] };

const chip =
  "h-7 px-2.5 rounded-full bg-white border border-[#d7e6da] text-[12px] font-semibold text-[#1f6b45]";

function matches(q: string, ...parts: Array<string | undefined>) {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return parts.some((part) => (part || "").toLowerCase().includes(needle));
}

export function NivaApp({ ws, query, expanded, onToggleSize, onOpenApp, focus }: Props) {
  const [messages, setMessages] = useState<NivaMessage[]>(() => session.messages);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retryText, setRetryText] = useState("");
  const [briefing, setBriefing] = useState<NivaBriefing | null>(null);
  const [plan, setPlan] = useState<NivaPlanData | null>(null);
  const [memories, setMemories] = useState<NivaMemory[] | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const reasonRef = useRef<"cancel" | "timeout" | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    session.messages = messages;
  }, [messages]);

  useEffect(() => {
    preloadSmrtiAvatars();
  }, []);

  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy, error]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [nextBrief, nextPlan] = await Promise.all([
          fetchBriefing().catch(() => null),
          fetchDayPlan().catch(() => null),
        ]);
        if (cancelled) return;
        setBriefing(nextBrief);
        setPlan(nextPlan);
      } catch {
        /* briefing is optional */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const sendRef = useRef<(message: string) => Promise<void>>(async () => {});

  const push = (msg: NivaMessage) => {
    setMessages((prev) => [...prev, msg]);
  };

  const refreshWorkspace = () => {
    void ws.reload();
  };

  const cancel = () => {
    reasonRef.current = "cancel";
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
  };

  const send = async (raw: string, options?: { echo?: boolean }) => {
    const trimmed = raw.trim();
    if (!trimmed || busy) return;
    if (options?.echo !== false) {
      push({
        id: `u-${Date.now()}`,
        role: "user",
        content: trimmed,
        suggestedTask: null,
        tasksCreated: [],
        memoriesSaved: [],
        offerQuickActions: false,
        userMessage: "",
        intent: "",
        feedback: null,
        responseType: "text",
        sources: [],
        actions: [],
        planData: null,
        learningData: null,
        doubtData: null,
        weeklyData: null,
        mutated: false,
      });
    }
    setText("");
    setError("");
    setRetryText(trimmed);
    setBusy(true);
    reasonRef.current = null;
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = window.setTimeout(() => {
      reasonRef.current = "timeout";
      controller.abort();
    }, CHAT_REQUEST_TIMEOUT_MS);
    const prior = session.messages.map((item) => ({ role: item.role, content: item.content }));
    const history = (options?.echo === false ? prior : [...prior, { role: "user" as const, content: trimmed }]).slice(-12);
    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ message: trimmed, history }),
      });
      const data = await readAssistantJson(res);
      if (!data.success) {
        setError(typeof data.error === "string" && data.error ? data.error : "Niva could not reply");
        return;
      }
      const parsed = parseAssistantReply(data, trimmed);
      push({ id: `a-${Date.now()}`, role: "assistant", ...parsed });
      setRetryText("");
      if (parsed.mutated) refreshWorkspace();
    } catch (err) {
      if (isAbortError(err)) {
        setError(
          reasonRef.current === "cancel"
            ? "Reply cancelled. You can send again."
            : "Niva took too long to reply. Try again."
        );
      } else {
        setError("Could not reach Niva");
      }
    } finally {
      window.clearTimeout(timer);
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
    }
  };

  sendRef.current = send;

  useEffect(() => {
    if (!focus || focus.kind !== "niva" || !focus.question) return;
    void sendRef.current(focus.question);
  }, [focus]);

  const addSuggested = async (msg: NivaMessage) => {
    if (!msg.suggestedTask?.title || busy) return;
    setBusy(true);
    setError("");
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: "Add this as a task",
          history: messages.map((item) => ({ role: item.role, content: item.content })),
          createTask: true,
          draftTask: msg.suggestedTask,
        }),
      });
      const data = await readAssistantJson(res);
      if (!data.success) {
        setError(typeof data.error === "string" && data.error ? data.error : "Could not add task");
        return;
      }
      const parsed = parseAssistantReply(data, "Add this as a task");
      setMessages((prev) => [
        ...prev.map((item) => (item.id === msg.id ? { ...item, suggestedTask: null } : item)),
        { id: `a-task-${Date.now()}`, role: "assistant", ...parsed },
      ]);
      refreshWorkspace();
    } catch (err) {
      setError(isAbortError(err) ? "Task add cancelled." : "Could not add task");
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
    }
  };

  const remember = async () => {
    const trimmed = text.trim();
    if (!trimmed || busy) {
      if (!trimmed) setError("Type what Niva should remember, then choose Remember.");
      return;
    }
    push({
      id: `u-mem-${Date.now()}`,
      role: "user",
      content: trimmed,
      suggestedTask: null,
      tasksCreated: [],
      memoriesSaved: [],
      offerQuickActions: false,
      userMessage: "",
      intent: "",
      feedback: null,
      responseType: "text",
      sources: [],
      actions: [],
      planData: null,
      learningData: null,
      doubtData: null,
      weeklyData: null,
      mutated: false,
    });
    setText("");
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/assistant/capture", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });
      const data = await readAssistantJson(res);
      if (!data.success) {
        setError(typeof data.error === "string" && data.error ? data.error : "Niva could not save that");
        return;
      }
      const parsed = parseAssistantReply(data, trimmed);
      push({ id: `a-mem-${Date.now()}`, role: "assistant", ...parsed });
      if (parsed.mutated || parsed.tasksCreated.length) refreshWorkspace();
      if (memories) setMemories(await fetchMemories());
    } catch {
      setError("Could not reach Niva");
    } finally {
      setBusy(false);
    }
  };

  const loadMemories = async () => {
    if (memories) {
      setMemories(null);
      return;
    }
    setMemories(await fetchMemories());
  };

  const runAction = (type: string | undefined) => {
    if (type === "open_task") onOpenApp?.("tasks");
    if (type === "open_learning") onOpenApp?.("growth");
    if (type === "open_finance") onOpenApp?.("money");
    if (type === "save_learning") void send("save this to learning notes");
  };

  const rate = async (msg: NivaMessage, rating: 1 | -1) => {
    setMessages((prev) => prev.map((item) => (item.id === msg.id ? { ...item, feedback: rating } : item)));
    try {
      await postFeedback({
        rating,
        message: msg.userMessage || "",
        reply: msg.content,
        intent: msg.intent || "",
      });
    } catch {
      /* feedback is best-effort */
    }
  };

  const findNote = () => {
    const needle = (text.trim() || query).trim();
    const hits = ws.notes.filter((note) => matches(needle, note.title, note.content));
    push({
      id: `u-note-${Date.now()}`,
      role: "user",
      content: needle ? `Find note: ${needle}` : "Find note",
      suggestedTask: null,
      tasksCreated: [],
      memoriesSaved: [],
      offerQuickActions: false,
      userMessage: "",
      intent: "",
      feedback: null,
      responseType: "text",
      sources: [],
      actions: [],
      planData: null,
      learningData: null,
      doubtData: null,
      weeklyData: null,
      mutated: false,
    });
    const lines = hits.slice(0, expanded ? 8 : 4).map((note) => `• ${note.title}`);
    push({
      id: `a-note-${Date.now()}`,
      role: "assistant",
      content: hits.length ? `Notes\n${lines.join("\n")}` : needle ? `No notes match “${needle}”.` : "You don't have any notes yet.",
      suggestedTask: null,
      tasksCreated: [],
      memoriesSaved: [],
      offerQuickActions: false,
      userMessage: needle,
      intent: "",
      feedback: null,
      responseType: "text",
      sources: [],
      actions: [],
      planData: null,
      learningData: null,
      doubtData: null,
      weeklyData: null,
      mutated: false,
    });
    setText("");
  };

  const shown = messages.filter((msg) => matches(query, msg.content));
  const blocks = (plan?.time_blocks || []).filter((block) => block.type !== "break").slice(0, expanded ? 8 : 3);
  const pose: SmrtiPose = busy ? "thinking" : shown.some((msg) => msg.role === "assistant") ? "explaining" : "greeting";

  return (
    <div className="niva-theme h-full flex flex-col min-h-0">
      <div className="px-3 pt-2 pb-2 flex items-center gap-2">
        <img
          key={pose}
          src={SMRTI_AVATARS[pose]}
          alt=""
          className="niva-avatar w-11 h-11 rounded-2xl object-cover shadow-sm"
        />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold text-[#145c45] leading-none">Niva</p>
          <p className="text-[11px] text-[#3d6b56] mt-1">{busy ? "Thinking" : "Beside your work"}</p>
        </div>
        <button type="button" className={chip} onClick={onToggleSize}>
          {expanded ? "Compact" : "Larger window"}
        </button>
      </div>
      {(briefing || blocks.length > 0) && (
        <section className="mx-3 mb-2 rounded-xl bg-white border border-black/[0.05] px-2.5 py-2 space-y-1">
          <p className="text-[11px] font-semibold text-[#1f6b45]">Today</p>
          {briefing?.greeting && <p className="text-[12px] leading-snug">{briefing.greeting}</p>}
          {briefing?.taskNudge && <p className="text-[12px] text-[#3a3a3c]">{briefing.taskNudge}</p>}
          {expanded && briefing?.methodTip && (
            <p className="text-[11px] text-[#6e6e73]">{briefing.methodTip}</p>
          )}
          {blocks.length > 0 && (
            <ul className="space-y-0.5">
              {blocks.map((block, index) => (
                <li key={`${block.start}-${index}`} className="text-[11px] text-[#3a3a3c]">
                  <span className="font-semibold">{block.start || "—"}</span> {block.title}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <div ref={threadRef} className="flex-1 overflow-auto px-3 py-1 space-y-2">
        {!shown.length && (
          <p className="text-[13px] text-[#3a3a3c]">Ask Niva about your day, or use Create task, Find note, and Remember.</p>
        )}
        {shown.map((msg) => (
          <article key={msg.id} className={msg.role === "user" ? "flex justify-end" : "flex items-end gap-2"}>
            {msg.role === "assistant" && (
              <img src={SMRTI_AVATARS.listening} alt="" className="w-7 h-7 rounded-xl object-cover shrink-0" />
            )}
            <div className={msg.role === "user" ? "" : "min-w-0 flex-1 space-y-1"}>
            <p
              className={`max-w-[92%] rounded-2xl px-3 py-2 text-[13px] leading-relaxed whitespace-pre-wrap ${
                msg.role === "user" ? "bg-[#1f6b45] text-white" : "bg-white border border-black/[0.05]"
              }`}
            >
              {msg.content}
            </p>
            {msg.role === "assistant" && msg.tasksCreated.length > 0 && (
              <p className="text-[11px] font-semibold text-[#1f6b45]">Added: {msg.tasksCreated.join(" · ")}</p>
            )}
            {msg.role === "assistant" && msg.memoriesSaved.length > 0 && (
              <p className="text-[11px] font-semibold text-[#1f6b45]">Remembered: {msg.memoriesSaved.join(" · ")}</p>
            )}
            {msg.planData?.time_blocks?.length ? (
              <div className="pc-soft rounded-xl border border-[#d7e6da] bg-[#f4faf3] px-2.5 py-2">
                <p className="text-[11px] font-bold text-[#1f6b45]">Daily plan</p>
                {msg.planData.summary && <p className="text-[11px] text-[#6e6e73]">{msg.planData.summary}</p>}
                <ul>
                  {msg.planData.time_blocks.slice(0, expanded ? 8 : 4).map((block, index) => (
                    <li key={index} className="text-[12px]">
                      {block.start ? `${block.start} ` : ""}
                      {block.title}
                    </li>
                  ))}
                </ul>
                {msg.planData.learning_target?.topic && (
                  <p className="text-[11px] text-[#3a3a3c]">
                    Learning: {msg.planData.learning_target.duration_minutes}m — {msg.planData.learning_target.topic}
                  </p>
                )}
              </div>
            ) : null}
            {msg.learningData?.roadmap?.length ? (
              <div className="pc-soft rounded-xl border border-[#d7e6da] bg-[#f4faf3] px-2.5 py-2">
                <p className="text-[11px] font-bold text-[#1f6b45]">{msg.learningData.skill || "Learning plan"}</p>
                <ol className="list-decimal pl-4 text-[12px]">
                  {msg.learningData.roadmap.slice(0, expanded ? 8 : 4).map((step) => (
                    <li key={step}>
                      {step}
                      {(msg.learningData?.completed || []).includes(step) ? " ✓" : ""}
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
            {msg.sources.length > 0 && (
              <div>
                <p className="text-[11px] font-bold text-[#8e8e93]">Sources</p>
                {msg.sources.slice(0, 4).map((source, index) => (
                  <a key={index} href={source.url} target="_blank" rel="noreferrer" className="block text-[11px] text-[#1f6b45] truncate">
                    {source.title || source.url}
                  </a>
                ))}
              </div>
            )}
            {msg.weeklyData && (
              <p className="text-[12px]">
                Done {msg.weeklyData.tasksCompleted ?? 0} · Open {msg.weeklyData.tasksOpen ?? 0}
                {msg.weeklyData.suggestion ? ` · ${msg.weeklyData.suggestion}` : ""}
              </p>
            )}
            {msg.doubtData?.practice_question && (
              <p className="pc-soft text-[12px] rounded-lg bg-[#f4faf3] px-2 py-1">Practice: {msg.doubtData.practice_question}</p>
            )}
            {(msg.actions.length > 0 || msg.suggestedTask?.title) && (
              <div className="flex flex-wrap gap-1">
                {msg.suggestedTask?.title && (
                  <button type="button" className={chip} onClick={() => void addSuggested(msg)}>
                    Add “{msg.suggestedTask.title}”
                  </button>
                )}
                {msg.actions.map((action, index) => (
                  <button key={index} type="button" className={chip} onClick={() => runAction(action.type)}>
                    {action.label || action.type}
                  </button>
                ))}
              </div>
            )}
            {msg.role === "assistant" && msg.userMessage && (
              <div className="flex gap-1">
                <button type="button" aria-label="Helpful" className={chip} onClick={() => void rate(msg, 1)}>
                  {msg.feedback === 1 ? "Helpful ✓" : "Helpful"}
                </button>
                <button type="button" aria-label="Not helpful" className={chip} onClick={() => void rate(msg, -1)}>
                  {msg.feedback === -1 ? "Not helpful ✓" : "Not helpful"}
                </button>
              </div>
            )}
            </div>
          </article>
        ))}
        {busy && <p className="text-[12px] text-[#8e8e93]">Niva is thinking…</p>}
      </div>
      {error && (
        <div className="pc-alert mx-3 mb-1 flex items-center justify-between gap-2 rounded-lg bg-[#fdecec] px-2 py-1.5">
          <p className="text-[11px] text-[#9a3412]">{error}</p>
          {retryText && (
            <button type="button" className={chip} onClick={() => void send(retryText, { echo: false })}>
              Retry
            </button>
          )}
        </div>
      )}
      {memories && (
        <ul className="mx-3 mb-1 max-h-28 overflow-auto space-y-1">
          {memories.map((memory) => (
            <li key={memory.id} className="rounded-lg bg-white border border-black/[0.05] px-2 py-1">
              {editingId === memory.id ? (
                <form
                  className="space-y-1"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    const saved = await patchMemory(memory.id, editTitle, editContent);
                    if (saved) {
                      setMemories((prev) => prev?.map((item) => (item.id === memory.id ? { ...item, ...saved } : item)) || null);
                      setEditingId(null);
                    }
                  }}
                >
                  <input value={editTitle} onChange={(event) => setEditTitle(event.target.value)} className="w-full h-7 px-2 rounded-md bg-[#f6f6f4] text-[12px]" />
                  <textarea value={editContent} onChange={(event) => setEditContent(event.target.value)} className="w-full h-12 px-2 py-1 rounded-md bg-[#f6f6f4] text-[12px]" />
                  <button type="submit" className={chip}>Save</button>
                </form>
              ) : (
                <>
                  <p className="text-[12px] font-semibold">{memory.title}</p>
                  <p className="text-[11px] text-[#6e6e73] line-clamp-2">{memory.content}</p>
                  <div className="flex gap-1 mt-1">
                    <button
                      type="button"
                      className={chip}
                      onClick={() => {
                        setEditingId(memory.id);
                        setEditTitle(memory.title);
                        setEditContent(memory.content);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className={chip}
                      onClick={async () => {
                        if (await archiveMemory(memory.id)) {
                          setMemories((prev) => prev?.filter((item) => item.id !== memory.id) || null);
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
          {!memories.length && <li className="text-[11px] text-[#8e8e93]">Nothing saved yet. Use Remember.</li>}
        </ul>
      )}
      <div className="px-3 pb-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          className={chip}
          onClick={() => {
            const title = text.trim();
            if (!title) {
              setError("Type a task name, then choose Create task.");
              return;
            }
            void send(`Add a task: ${title}`);
          }}
        >
          Create task
        </button>
        <button type="button" className={chip} onClick={findNote}>
          Find note
        </button>
        <button type="button" className={chip} onClick={() => void remember()}>
          Remember
        </button>
        <button type="button" className={chip} onClick={() => void loadMemories()}>
          {memories ? "Hide memories" : "Memories"}
        </button>
        {busy && (
          <button type="button" className={chip} onClick={cancel}>
            Cancel
          </button>
        )}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void send(text);
        }}
        className="px-3 pb-3 flex gap-2"
      >
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Message Niva"
          aria-label="Message Niva"
          className="flex-1 h-9 px-3 rounded-full bg-white border border-black/[0.06] text-[13px] outline-none"
        />
        <button type="submit" className="h-8 px-3 rounded-lg bg-[#1f6b45] text-white text-[12px] font-semibold">
          Send
        </button>
      </form>
    </div>
  );
}
