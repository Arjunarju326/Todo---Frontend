"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  APP_LABEL,
  DESKTOP_APPS,
  normalizeTask,
  projectName,
  type AppId,
  type DeskFocus,
  type NoteItem,
  type TaskItem,
} from "./pcShared";
import type { Workspace } from "./useWorkspace";

const APPS: AppId[] = [...DESKTOP_APPS, "settings"];

type Result = {
  id: string;
  group: "Apps" | "Tasks" | "Projects" | "Notes" | "Actions";
  title: string;
  hint: string;
  run: () => void;
};

type Remote = { tasks: TaskItem[]; notes: NoteItem[] };

function includes(query: string, ...parts: Array<string | undefined>) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return parts.some((part) => (part || "").toLowerCase().includes(needle));
}

export default function PcSearch({
  open,
  ws,
  onClose,
  onOpenApp,
  onFocus,
}: {
  open: boolean;
  ws: Workspace;
  onClose: () => void;
  onOpenApp: (id: AppId) => void;
  onFocus: (focus: DeskFocus) => void;
}) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [remote, setRemote] = useState<Remote | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQuery("");
    setIndex(0);
    setError("");
    setRemote(null);
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const needle = query.trim();
    if (needle.length < 2) {
      setLoading(false);
      setRemote(null);
      setError("");
      return;
    }
    const handle = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const [taskRes, noteRes] = await Promise.all([
          fetch("/api/tasks", { credentials: "include" }),
          fetch("/api/notes", { credentials: "include" }),
        ]);
        if (taskRes.status === 401 || noteRes.status === 401) {
          throw new Error("Sign in to search your Dayflow data.");
        }
        if (!taskRes.ok || !noteRes.ok) throw new Error("Search could not refresh.");
        const taskData = await taskRes.json();
        const noteData = await noteRes.json();
        if (!taskData?.success || !noteData?.success) {
          throw new Error(taskData?.error || noteData?.error || "Search could not refresh.");
        }
        setRemote({
          tasks: (taskData.tasks || []).map((task: Record<string, unknown>) => normalizeTask(task)),
          notes: (noteData.notes || []).map((note: NoteItem) => ({
            _id: String(note._id || ""),
            title: note.title || "",
            content: note.content || "",
          })),
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Search could not refresh.");
      } finally {
        setLoading(false);
      }
    }, 220);
    return () => window.clearTimeout(handle);
  }, [open, query]);

  const results = useMemo(() => {
    const tasks = remote?.tasks || ws.tasks;
    const notes = remote?.notes || ws.notes;
    const needle = query.trim();
    const rows: Result[] = [];
    const go = (focus: DeskFocus, app: AppId) => {
      onOpenApp(app);
      onFocus(focus);
      onClose();
    };

    for (const id of APPS) {
      if (needle && !includes(needle, APP_LABEL[id])) continue;
      rows.push({
        id: `app-${id}`,
        group: "Apps",
        title: APP_LABEL[id],
        hint: "Open app",
        run: () => {
          onOpenApp(id);
          onClose();
        },
      });
    }

    if (needle) {
      for (const task of tasks) {
        if (!includes(needle, task.title, task.description, projectName(task))) continue;
        rows.push({
          id: `task-${task._id}`,
          group: "Tasks",
          title: task.title,
          hint: projectName(task),
          run: () => go({ token: Date.now(), kind: "task", taskId: task._id }, "tasks"),
        });
      }
      for (const project of ws.projects) {
        if (!includes(needle, project.name, project.description)) continue;
        rows.push({
          id: `project-${project._id}`,
          group: "Projects",
          title: project.name,
          hint: "Open project",
          run: () => go({ token: Date.now(), kind: "project", key: `id:${project._id}` }, "projects"),
        });
      }
      for (const note of notes) {
        if (!includes(needle, note.title, note.content)) continue;
        rows.push({
          id: `note-${note._id}`,
          group: "Notes",
          title: note.title || "Untitled note",
          hint: "Open note",
          run: () => go({ token: Date.now(), kind: "note", noteId: note._id }, "notes"),
        });
      }
    }

    const label = needle ? `“${needle}”` : "";
    rows.push(
      {
        id: "new-task",
        group: "Actions",
        title: needle ? `Create task ${label}` : "Create task",
        hint: "Tasks",
        run: () => go({ token: Date.now(), kind: "new-task", title: needle }, "tasks"),
      },
      {
        id: "new-note",
        group: "Actions",
        title: needle ? `Create note ${label}` : "Create note",
        hint: "Notes",
        run: () => go({ token: Date.now(), kind: "new-note", title: needle }, "notes"),
      },
      {
        id: "new-event",
        group: "Actions",
        title: needle ? `Create event ${label}` : "Create event",
        hint: "Calendar",
        run: () => go({ token: Date.now(), kind: "new-event", title: needle }, "calendar"),
      },
      {
        id: "new-tx",
        group: "Actions",
        title: needle ? `Create transaction ${label}` : "Create transaction",
        hint: "Money",
        run: () => go({ token: Date.now(), kind: "new-tx", title: needle }, "money"),
      },
      {
        id: "ask-niva",
        group: "Actions",
        title: needle ? `Ask Niva ${label}` : "Ask Niva",
        hint: "Assistant",
        run: () => {
          onOpenApp("niva");
          if (needle) onFocus({ token: Date.now(), kind: "niva", question: needle });
          onClose();
        },
      }
    );
    return rows;
  }, [query, remote, ws.tasks, ws.projects, ws.notes, onClose, onFocus, onOpenApp]);

  useEffect(() => {
    setIndex(0);
  }, [query, remote]);

  const active = Math.min(index, Math.max(0, results.length - 1));

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onClose();
        const back = previousFocus.current;
        requestAnimationFrame(() => back?.focus());
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        const back = previousFocus.current;
        requestAnimationFrame(() => back?.focus());
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setIndex((current) => (current + 1) % results.length);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setIndex((current) => (current - 1 + results.length) % results.length);
      } else if (event.key === "Enter") {
        event.preventDefault();
        results[active]?.run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, results, active, onClose]);

  useEffect(() => {
    if (!open) return;
    document.getElementById(`pc-search-${results[active]?.id}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, results]);

  if (!open) return null;

  const groups = ["Apps", "Tasks", "Projects", "Notes", "Actions"] as const;
  const recordGroups = new Set(["Tasks", "Projects", "Notes"]);
  const noRecords = query.trim() && results.every((row) => !recordGroups.has(row.group));

  return (
    <div className="absolute inset-0 z-[70] bg-black/25" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-label="Search Dayflow"
        className="mx-auto mt-16 w-[min(560px,calc(100%-32px))] rounded-2xl bg-[#f7f7f5] shadow-2xl border border-black/10 overflow-hidden"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search apps, tasks, projects, notes"
          aria-label="Search Dayflow"
          aria-controls="pc-search-results"
          aria-activedescendant={results[active] ? `pc-search-${results[active].id}` : undefined}
          className="w-full h-12 px-4 bg-white text-[14px] outline-none border-b border-black/[0.06]"
        />
        <div id="pc-search-results" role="listbox" aria-label="Search results" className="max-h-[360px] overflow-auto p-2">
          {!query.trim() && (
            <p className="px-2 py-1 text-[11px] text-[#8e8e93]">Type to search your tasks, projects, and notes.</p>
          )}
          {loading && <p className="px-2 py-1 text-[11px] text-[#8e8e93]">Refreshing your data…</p>}
          {error && <p className="px-2 py-1 text-[11px] text-[#9a3412]">{error} Showing what’s already loaded.</p>}
          {noRecords && !loading && (
            <p className="px-2 py-1 text-[12px] text-[#6e6e73]">No tasks, projects, or notes match.</p>
          )}
          {groups.map((group) => {
            const items = results.filter((row) => row.group === group);
            if (!items.length) return null;
            return (
              <section key={group} className="mb-1">
                <p className="px-2 pt-1 text-[10px] font-semibold uppercase tracking-wide text-[#8e8e93]">{group}</p>
                {items.map((row) => {
                  const selected = results[active]?.id === row.id;
                  return (
                    <button
                      key={row.id}
                      id={`pc-search-${row.id}`}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setIndex(results.findIndex((item) => item.id === row.id))}
                      onClick={() => row.run()}
                      className={`w-full flex items-center gap-2 text-left rounded-lg px-2 py-1.5 ${selected ? "bg-[#1f6b45] text-white" : "hover:bg-black/[0.04]"}`}
                    >
                      <span className="flex-1 min-w-0 truncate text-[13px] font-medium">{row.title}</span>
                      <span className={`text-[11px] shrink-0 ${selected ? "text-white/80" : "text-[#8e8e93]"}`}>{row.hint}</span>
                    </button>
                  );
                })}
              </section>
            );
          })}
        </div>
        <p className="px-3 py-2 border-t border-black/[0.06] text-[11px] text-[#6e6e73] flex gap-3">
          <span>↑↓ select</span>
          <span>Enter open</span>
          <span>Esc close</span>
          <span className="ml-auto">Ctrl Alt K</span>
        </p>
      </div>
    </div>
  );
}

