"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock3,
  Inbox,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import DonutChart from "@/components/dashboard/DonutChart";
import type { Workspace } from "./useWorkspace";
import {
  categoryMeta,
  isoDay,
  isCalendarEvent,
  isMilestone,
  monthMatrix,
  noteLinkTag,
  parseDate,
  parseDay,
  projectName,
  sameDay,
  startOfDay,
  taskLinkedToNote,
  toLocalIso,
  type AppId,
  type BillItem,
  type DeskFocus,
  type NoteItem,
  type TaskItem,
} from "./pcShared";
import { OpenInMenu, type OpenInAction } from "./OpenInMenu";
import { usePcDesktop, WALLPAPERS } from "@/lib/pcDesktop";

type Props = {
  ws: Workspace;
  query: string;
  calendarDate: Date;
  setCalendarDate: (d: Date) => void;
  onLogout: () => void;
  focus?: DeskFocus | null;
  onOpenRecord?: (app: AppId, focus: DeskFocus, message: string) => void;
  onNotice?: (message: string, ok?: boolean) => void;
};

const sideBtn =
  "w-full flex items-center gap-2 px-2.5 h-8 rounded-lg text-[13px] font-medium text-left";
const greenBtn =
  "inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#1f6b45] hover:bg-[#185538] text-white text-[12px] font-semibold";

function matches(q: string, ...parts: Array<string | undefined>) {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return parts.some((p) => (p || "").toLowerCase().includes(needle));
}

const PRIORITY_META: Record<string, { label: string; className: string }> = {
  HIGH: { label: "High", className: "bg-[#fdeceb] text-[#d64545]" },
  MEDIUM: { label: "Medium", className: "bg-[#fff1e8] text-[#d9822b]" },
  LOW: { label: "Low", className: "bg-[#e6f0e7] text-[#2e7d32]" },
};

function priorityMeta(priority?: string) {
  return PRIORITY_META[(priority || "MEDIUM").toUpperCase()] || PRIORITY_META.MEDIUM;
}

function dueLabel(task: TaskItem) {
  const due = parseDate(task.dueDate);
  if (!due) return "No date";
  const overdue =
    task.status !== "DONE" && startOfDay(due).getTime() < startOfDay(new Date()).getTime();
  const text = due.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return overdue ? `Overdue · ${text}` : text;
}

export function TasksApp({ ws, query, focus, onOpenRecord, onNotice }: Props) {
  const [filter, setFilter] = useState<"inbox" | "today" | "upcoming" | "done">("today");
  const [mode, setMode] = useState<"list" | "board">("list");
  const [adding, setAdding] = useState(false);
  const [localQuery, setLocalQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [projectFilter, setProjectFilter] = useState("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("WORK");
  const [priority, setPriority] = useState("MEDIUM");
  const [due, setDue] = useState(isoDay(new Date()));
  const today = startOfDay(new Date());
  const search = `${query} ${localQuery}`.trim();

  const classified = useMemo(() => {
    const inbox: TaskItem[] = [];
    const todayItems: TaskItem[] = [];
    const upcoming: TaskItem[] = [];
    const done: TaskItem[] = [];
    const day = startOfDay(new Date());
    for (const task of ws.tasks) {
      if (task.status === "DONE") {
        done.push(task);
        continue;
      }
      const dueDate = parseDate(task.dueDate);
      if (!dueDate) inbox.push(task);
      else if (startOfDay(dueDate).getTime() <= day.getTime()) todayItems.push(task);
      else upcoming.push(task);
    }
    return { inbox, today: todayItems, upcoming, done };
  }, [ws.tasks]);

  const projects = useMemo(
    () => Array.from(new Set(ws.tasks.map((task) => projectName(task)))).sort(),
    [ws.tasks]
  );

  const rows = classified[filter === "done" ? "done" : filter].filter((task) => {
    if (!matches(search, task.title, task.description, task.category, projectName(task), task.priority)) {
      return false;
    }
    if (priorityFilter !== "ALL" && (task.priority || "MEDIUM").toUpperCase() !== priorityFilter) {
      return false;
    }
    if (projectFilter !== "ALL" && projectName(task) !== projectFilter) return false;
    return true;
  });

  const selected = ws.tasks.find((task) => task._id === selectedId) || null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const when = new Date(`${due}T09:00:00`);
    const ok = await ws.createTask({
      title: title.trim(),
      category,
      priority,
      dueDate: filter === "inbox" ? null : toLocalIso(when),
    });
    if (ok) {
      setTitle("");
      setAdding(false);
    }
  };

  const nav = [
    { id: "inbox" as const, label: "Inbox", count: classified.inbox.length, icon: Inbox },
    { id: "today" as const, label: "Today", count: classified.today.length, icon: CalendarDays },
    { id: "upcoming" as const, label: "Upcoming", count: classified.upcoming.length, icon: Clock3 },
    { id: "done" as const, label: "Completed", count: classified.done.length, icon: CircleCheck },
  ];

  useEffect(() => {
    if (!focus || (focus.kind !== "task" && focus.kind !== "new-task")) return;
    if (focus.kind === "new-task") {
      setAdding(true);
      setTitle(focus.title);
      setFilter("inbox");
      setMode("list");
      return;
    }
    const task = ws.tasks.find((item) => item._id === focus.taskId);
    if (!task) return;
    setSelectedId(task._id);
    setMode("list");
    setLocalQuery("");
    setPriorityFilter("ALL");
    setProjectFilter("ALL");
    if (task.status === "DONE") setFilter("done");
    else if (!parseDate(task.dueDate)) setFilter("inbox");
    else if (startOfDay(parseDate(task.dueDate) as Date).getTime() <= startOfDay(new Date()).getTime()) setFilter("today");
    else setFilter("upcoming");
  }, [focus, ws.tasks]);

  useEffect(() => {
    if (!selectedId) return;
    document.querySelector(`[data-record="task-${selectedId}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selectedId, filter]);

  const openDetail = (task: TaskItem) => setSelectedId(task._id);

  const removeTask = async (task: TaskItem) => {
    if (!window.confirm(`Delete “${task.title}”?`)) return;
    const ok = await ws.deleteTask(task._id);
    if (ok) {
      if (selectedId === task._id) setSelectedId(null);
      onNotice?.("Task deleted");
    } else {
      onNotice?.("Could not delete that task", false);
    }
  };

  const taskLinks = (task: TaskItem): OpenInAction[] => [
    {
      id: "projects",
      label: "Open in Projects",
      run: () => {
        if (!task.projectId) {
          onNotice?.("This task is not in a project", false);
          return;
        }
        onOpenRecord?.(
          "projects",
          { token: Date.now(), kind: "project", key: `id:${task.projectId}` },
          `Opened ${projectName(task)} in Projects`
        );
      },
    },
    {
      id: "calendar",
      label: "Open in Calendar",
      run: () => {
        if (!parseDate(task.dueDate)) {
          onNotice?.("This task has no deadline to show in Calendar", false);
          return;
        }
        onOpenRecord?.(
          "calendar",
          { token: Date.now(), kind: "calendar-task", taskId: task._id },
          "Showing this deadline in Calendar"
        );
      },
    },
  ];

  return (
    <div className="h-full flex min-h-0">
      <aside className="w-[188px] shrink-0 border-r border-black/[0.06] bg-[#fbfbfa] p-3 flex flex-col gap-1">
        {nav.map((item) => {
          const on = filter === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`${sideBtn} ${on ? "bg-[#1f6b45] text-white" : "text-[#3a3a3c] hover:bg-black/[0.04]"}`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="flex-1">{item.label}</span>
              <span className={`text-[11px] tabular-nums ${on ? "text-white/80" : "text-[#8e8e93]"}`}>
                {item.count}
              </span>
            </button>
          );
        })}
      </aside>
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[24px] font-semibold tracking-tight text-[#1c1c1e] leading-none">
              {nav.find((n) => n.id === filter)?.label}
            </h2>
            <p className="text-[12px] text-[#8e8e93] mt-1">
              {today.toLocaleDateString("en-GB", {
                weekday: "long",
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg bg-[#ececea] p-0.5" role="group" aria-label="List or board">
              {(["list", "board"] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  className={`h-7 px-3 rounded-md text-[12px] font-semibold capitalize ${
                    mode === id ? "bg-[#1f6b45] text-white" : "text-[#3a3a3c]"
                  }`}
                >
                  {id}
                </button>
              ))}
            </div>
            <button type="button" className={greenBtn} onClick={() => setAdding((v) => !v)}>
              <Plus className="w-3.5 h-3.5" /> New Task
            </button>
          </div>
        </div>
        <div className="px-4 pb-2 flex flex-wrap items-center gap-2">
          <label className="relative flex-1 min-w-[160px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#8e8e93]" />
            <input
              value={localQuery}
              onChange={(e) => setLocalQuery(e.target.value)}
              placeholder="Search tasks"
              className="w-full h-8 pl-8 pr-2 rounded-lg bg-white border border-black/[0.06] text-[12px] outline-none"
            />
          </label>
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="h-8 px-2 rounded-lg bg-white border border-black/[0.06] text-[12px]"
          >
            <option value="ALL">All priorities</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
          <select
            aria-label="Filter by project"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="h-8 px-2 rounded-lg bg-white border border-black/[0.06] text-[12px] max-w-[160px]"
          >
            <option value="ALL">All projects</option>
            {projects.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
        {adding && (
          <form onSubmit={submit} className="mx-4 mb-2 p-3 rounded-xl bg-white border border-black/[0.06] flex flex-wrap gap-2">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Task title"
              className="flex-1 min-w-[160px] h-9 px-3 rounded-lg bg-[#f6f6f4] text-[13px] outline-none"
            />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 px-2 rounded-lg bg-[#f6f6f4] text-[12px]">
              <option value="WORK">Work</option>
              <option value="PERSONAL">Personal</option>
              <option value="FINANCE">Finance</option>
              <option value="LEARNING">Learning</option>
            </select>
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className="h-9 px-2 rounded-lg bg-[#f6f6f4] text-[12px]">
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="h-9 px-2 rounded-lg bg-[#f6f6f4] text-[12px]" />
            <button type="submit" className={greenBtn}>Add</button>
          </form>
        )}
        <div className="flex-1 min-h-0 overflow-auto px-3 pb-3">
          {mode === "list" ? (
            <ul className="space-y-1">
              {rows.map((task) => (
                <TaskRow
                  key={task._id}
                  task={task}
                  selected={task._id === selectedId}
                  onToggle={() => ws.toggleTask(task)}
                  onOpen={() => openDetail(task)}
                  onDelete={() => void removeTask(task)}
                  actions={taskLinks(task)}
                />
              ))}
              {!rows.length && (
                <p className="px-3 py-8 text-[13px] text-[#8e8e93]">Nothing in this list.</p>
              )}
            </ul>
          ) : (
            <div className="grid grid-cols-3 gap-2 h-full min-h-[240px]">
              {["TODO", "IN_PROGRESS", "DONE"].map((status) => (
                <div key={status} className="rounded-xl bg-white/70 border border-black/[0.05] p-2 overflow-auto">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8e8e93] px-1 mb-2">
                    {status === "TODO" ? "To do" : status === "IN_PROGRESS" ? "In progress" : "Done"}
                  </p>
                  {rows
                    .filter((task) => {
                      if (status === "IN_PROGRESS") return task.status === "IN_PROGRESS";
                      if (status === "DONE") return task.status === "DONE";
                      return task.status !== "IN_PROGRESS" && task.status !== "DONE";
                    })
                    .map((task) => (
                      <div
                        key={task._id}
                        data-record={`task-${task._id}`}
                        className={`mb-1.5 rounded-lg bg-white border px-2.5 py-2 ${
                          task._id === selectedId ? "border-[#1f6b45]" : "border-black/[0.05]"
                        }`}
                      >
                        <OpenInMenu actions={taskLinks(task)} ariaLabel={`Open ${task.title} in another app`}>
                          <button type="button" onClick={() => openDetail(task)} className="w-full text-left text-[12px] font-medium">
                            {task.title}
                          </button>
                          <div className="mt-1 flex items-center gap-1.5">
                            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${priorityMeta(task.priority).className}`}>
                              {priorityMeta(task.priority).label}
                            </span>
                            <span className="text-[10px] font-semibold" style={{ color: categoryMeta(task.category).color }}>
                              {projectName(task)}
                            </span>
                            <button
                              type="button"
                              aria-label={`Delete ${task.title}`}
                              className="ml-auto w-6 h-6 rounded-md text-[#b4233a] hover:bg-[#fdecee] inline-flex items-center justify-center"
                              onClick={() => void removeTask(task)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </OpenInMenu>
                      </div>
                    ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      {selected && (
        <TaskDetail
          task={selected}
          onClose={() => setSelectedId(null)}
          onSave={(body) => ws.updateTask(selected._id, body)}
          onDelete={() => void removeTask(selected)}
          actions={taskLinks(selected)}
        />
      )}
    </div>
  );
}

function TaskRow({
  task,
  selected,
  onToggle,
  onOpen,
  onDelete,
  actions,
}: {
  task: TaskItem;
  selected: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onDelete: () => void;
  actions: OpenInAction[];
}) {
  const due = parseDate(task.dueDate);
  const overdue = Boolean(due && task.status !== "DONE" && startOfDay(due).getTime() < startOfDay(new Date()).getTime());
  const meta = categoryMeta(task.category);
  const pri = priorityMeta(task.priority);
  const done = task.status === "DONE";
  return (
    <li data-record={`task-${task._id}`} className={`px-3 py-2.5 rounded-xl ${selected ? "pc-selected bg-[#e7f4ec]" : overdue ? "pc-overdue bg-[#fdecee]" : "hover:bg-white"}`}>
      <OpenInMenu className="flex items-center gap-3 w-full" actions={actions} ariaLabel={`Open ${task.title} in another app`}>
      <button
        type="button"
        onClick={onToggle}
        aria-label={done ? "Mark not done" : "Mark done"}
        className={`w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center shrink-0 ${
          done ? "bg-[#1f6b45] border-[#1f6b45] text-white" : "border-[#c7c7cc] bg-white"
        }`}
      >
        {done && <Check className="w-3 h-3" />}
      </button>
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <p className={`text-[13.5px] font-medium truncate ${done ? "line-through text-[#8e8e93]" : "text-[#1c1c1e]"}`}>
          {task.title}
        </p>
        <p className={`text-[11px] mt-0.5 ${overdue ? "text-[#d64545]" : "text-[#8e8e93]"}`}>
          {dueLabel(task)}
        </p>
      </button>
      <span className={`shrink-0 text-[10px] font-semibold px-2 py-1 rounded-full ${pri.className}`}>
        {pri.label}
      </span>
      <span
        className="shrink-0 text-[11px] font-semibold px-2 py-1 rounded-full"
        style={{ background: meta.soft, color: meta.color }}
      >
        {projectName(task)}
      </span>
      <button
        type="button"
        aria-label={`Delete ${task.title}`}
        onClick={onDelete}
        className="shrink-0 w-7 h-7 rounded-md text-[#b4233a] hover:bg-[#fdecee] inline-flex items-center justify-center"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
      </OpenInMenu>
    </li>
  );
}

function TaskDetail({
  task,
  onClose,
  onSave,
  onDelete,
  actions,
}: {
  task: TaskItem;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => Promise<boolean>;
  onDelete: () => void;
  actions: OpenInAction[];
}) {
  const due = parseDate(task.dueDate);
  const [draft, setDraft] = useState({
    title: task.title,
    description: task.description || "",
    category: task.category || "PERSONAL",
    priority: (task.priority || "MEDIUM").toUpperCase(),
    status: task.status || "TODO",
    due: due ? isoDay(due) : "",
  });
  const [note, setNote] = useState("");

  useEffect(() => {
    const nextDue = parseDate(task.dueDate);
    setDraft({
      title: task.title,
      description: task.description || "",
      category: task.category || "PERSONAL",
      priority: (task.priority || "MEDIUM").toUpperCase(),
      status: task.status || "TODO",
      due: nextDue ? isoDay(nextDue) : "",
    });
    setNote("");
  }, [task._id, task.title, task.description, task.category, task.priority, task.status, task.dueDate]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim()) return;
    const ok = await onSave({
      title: draft.title.trim(),
      description: draft.description,
      category: draft.category,
      priority: draft.priority,
      status: draft.status,
      dueDate: draft.due ? toLocalIso(new Date(`${draft.due}T09:00:00`)) : null,
    });
    setNote(ok ? "Saved" : "Could not save");
  };

  return (
    <aside className="w-[300px] shrink-0 border-l border-black/[0.06] bg-white flex flex-col min-h-0">
      <div className="h-11 px-3 flex items-center justify-between border-b border-black/[0.06]">
        <p className="text-[13px] font-semibold">Task</p>
        <div className="flex items-center gap-1">
          <OpenInMenu actions={actions} ariaLabel={`Open ${task.title} in another app`} />
          <button type="button" aria-label="Close details" onClick={onClose} className="w-7 h-7 rounded-md hover:bg-black/[0.05] inline-flex items-center justify-center">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <form onSubmit={save} className="flex-1 overflow-auto p-3 space-y-2.5">
        <label className="block text-[11px] text-[#8e8e93]">
          Title
          <input
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            className="mt-1 w-full h-9 px-2.5 rounded-lg bg-[#f6f6f4] text-[13px] text-[#1c1c1e] outline-none"
          />
        </label>
        <label className="block text-[11px] text-[#8e8e93]">
          Notes
          <textarea
            value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            className="mt-1 w-full h-20 px-2.5 py-2 rounded-lg bg-[#f6f6f4] text-[13px] text-[#1c1c1e] outline-none resize-none"
          />
        </label>
        <label className="block text-[11px] text-[#8e8e93]">
          Due date
          <input
            type="date"
            value={draft.due}
            onChange={(e) => setDraft({ ...draft, due: e.target.value })}
            className="mt-1 w-full h-9 px-2.5 rounded-lg bg-[#f6f6f4] text-[13px] outline-none"
          />
        </label>
        <label className="block text-[11px] text-[#8e8e93]">
          Priority
          <select
            value={draft.priority}
            onChange={(e) => setDraft({ ...draft, priority: e.target.value })}
            className="mt-1 w-full h-9 px-2 rounded-lg bg-[#f6f6f4] text-[13px]"
          >
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </label>
        <label className="block text-[11px] text-[#8e8e93]">
          Project
          <select
            value={draft.category}
            onChange={(e) => setDraft({ ...draft, category: e.target.value })}
            className="mt-1 w-full h-9 px-2 rounded-lg bg-[#f6f6f4] text-[13px]"
          >
            <option value="WORK">Work</option>
            <option value="PERSONAL">Personal</option>
            <option value="FINANCE">Finance</option>
            <option value="LEARNING">Learning</option>
          </select>
        </label>
        <label className="block text-[11px] text-[#8e8e93]">
          Status
          <select
            value={draft.status}
            onChange={(e) => setDraft({ ...draft, status: e.target.value })}
            className="mt-1 w-full h-9 px-2 rounded-lg bg-[#f6f6f4] text-[13px]"
          >
            <option value="TODO">To do</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="DONE">Completed</option>
          </select>
        </label>
        <div className="flex items-center gap-2 pt-1">
          <button type="submit" className={greenBtn}>Save</button>
          <button type="button" onClick={onDelete} className="h-8 px-3 rounded-lg border border-[#f0c9c6] text-[#b4233a] text-[12px] font-semibold inline-flex items-center gap-1.5">
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
          {note && <span className="text-[12px] text-[#1f6b45]">{note}</span>}
        </div>
      </form>
    </aside>
  );
}

type ProjectView = {
  id: string;
  projectId: string | null;
  title: string;
  description: string;
  category: string;
  tasks: TaskItem[];
  milestones: TaskItem[];
  linked: TaskItem[];
  pct: number;
  deadline: Date | null;
  real: boolean;
};

function shortDate(d: Date) {
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function fillProjectView(view: ProjectView): ProjectView {
  const done = view.tasks.filter((task) => task.status === "DONE").length;
  return {
    ...view,
    pct: view.tasks.length ? Math.round((done / view.tasks.length) * 100) : 0,
  };
}

function buildProjectViews(projects: Workspace["projects"], tasks: TaskItem[], query: string): ProjectView[] {
  const needle = query.trim().toLowerCase();
  const views = projects.map((project) => {
    const mine = tasks.filter((task) => task.projectId === project._id);
    const milestones = mine.filter((task) => isMilestone(task));
    const linked = mine.filter((task) => !isMilestone(task));
    return fillProjectView({
      id: `id:${project._id}`,
      projectId: project._id,
      title: project.name,
      description: project.description || "",
      category: project.category || "WORK",
      tasks: mine,
      milestones,
      linked,
      pct: 0,
      deadline: parseDate(project.deadline),
      real: true,
    });
  });
  const loose = tasks.filter((task) => !task.projectId);
  if (loose.length) {
    views.push(
      fillProjectView({
        id: "unassigned",
        projectId: null,
        title: "Tasks without a project",
        description: "These tasks were not copied into a project. A category such as Work is not a project.",
        category: "PERSONAL",
        tasks: loose,
        milestones: loose.filter((task) => isMilestone(task)),
        linked: loose.filter((task) => !isMilestone(task)),
        pct: 0,
        deadline: null,
        real: false,
      })
    );
  }
  return views
    .filter((view) => {
      if (!needle) return true;
      return view.title.toLowerCase().includes(needle) || view.tasks.some((task) => task.title.toLowerCase().includes(needle));
    })
    .sort((a, b) => Number(b.real) - Number(a.real) || a.title.localeCompare(b.title));
}

export function ProjectsApp({ ws, query, focus, onNotice }: Props) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [projectDue, setProjectDue] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [tab, setTab] = useState<"overview" | "tasks" | "activity">("overview");
  const [milestoneTitle, setMilestoneTitle] = useState("");
  const [milestoneDue, setMilestoneDue] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [details, setDetails] = useState("");
  const [detailDue, setDetailDue] = useState("");
  const owner = ws.settings.userName || "You";

  const groups = useMemo(() => buildProjectViews(ws.projects, ws.tasks, query), [ws.projects, ws.tasks, query]);
  useEffect(() => {
    if (!focus) return;
    if (focus.kind === "new-project") {
      setAdding(true);
      return;
    }
    if (focus.kind !== "project") return;
    setSelectedKey(focus.key);
    setTab("overview");
  }, [focus]);

  const selected = groups.find((group) => group.id === selectedKey) || null;

  useEffect(() => {
    setDetails(selected?.description || "");
    setDetailDue(selected?.deadline ? isoDay(selected.deadline) : "");
  }, [selected?.id, selected?.description, selected?.deadline]);

  const submitProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const project = name.trim();
    if (!project) return;
    const id = await ws.createProject({
      name: project,
      category: "WORK",
      deadline: projectDue ? toLocalIso(new Date(`${projectDue}T09:00:00`)) : null,
    });
    if (!id) {
      onNotice?.("Couldn't create that project. Check the name and try again.", false);
      return;
    }
    setSelectedKey(`id:${id}`);
    setName("");
    setProjectDue("");
    setAdding(false);
    setTab("overview");
    onNotice?.(`Created ${project}`, true);
  };

  const saveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected?.real || !selected.projectId) return;
    const ok = await ws.updateProject(selected.projectId, {
      description: details,
      deadline: detailDue ? toLocalIso(new Date(`${detailDue}T09:00:00`)) : null,
    });
    onNotice?.(ok ? "Saved project details" : "Couldn't save this project", ok);
  };

  const addMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected?.real || !selected.projectId || !milestoneTitle.trim()) return;
    const ok = await ws.createTask({
      title: milestoneTitle.trim(),
      category: selected.category,
      priority: "HIGH",
      isImportant: true,
      projectId: selected.projectId,
      isMilestone: true,
      dueDate: milestoneDue ? toLocalIso(new Date(`${milestoneDue}T09:00:00`)) : null,
    });
    if (ok) {
      setMilestoneTitle("");
      setMilestoneDue("");
    } else {
      onNotice?.("Couldn't add that milestone", false);
    }
  };

  const addLinkedTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected?.real || !selected.projectId || !taskTitle.trim()) return;
    const ok = await ws.createTask({
      title: taskTitle.trim(),
      category: selected.category,
      priority: "MEDIUM",
      projectId: selected.projectId,
      dueDate: taskDue ? toLocalIso(new Date(`${taskDue}T09:00:00`)) : null,
    });
    if (ok) {
      setTaskTitle("");
      setTaskDue("");
    } else {
      onNotice?.("Couldn't add that task", false);
    }
  };

  const activity = useMemo(() => {
    if (!selected) return [];
    const rows: Array<{ id: string; when: Date; text: string }> = [];
    for (const task of selected.tasks) {
      const created = parseDate(task.createdAt);
      if (created) {
        rows.push({
          id: `${task._id}-created`,
          when: created,
          text: `Added “${task.title}”`,
        });
      }
      const completed = parseDate(task.completedAt);
      if (completed && task.status === "DONE") {
        rows.push({
          id: `${task._id}-done`,
          when: completed,
          text: `Completed “${task.title}”`,
        });
      }
    }
    return rows.sort((a, b) => b.when.getTime() - a.when.getTime());
  }, [selected]);

  return (
    <div className="h-full flex min-h-0">
      <aside className="w-[280px] shrink-0 border-r border-black/[0.06] bg-[#fbfbfa] flex flex-col min-h-0">
        <div className="px-3 pt-3 pb-2 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-semibold leading-none">Projects</h2>
            <p className="text-[11px] text-[#8e8e93] mt-1">{groups.length} in this workspace</p>
          </div>
          <button type="button" className={greenBtn} onClick={() => setAdding((open) => !open)}>
            <Plus className="w-3.5 h-3.5" /> New
          </button>
        </div>
        {adding && (
          <form onSubmit={submitProject} className="px-3 pb-2 space-y-1.5">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Project name"
              className="w-full h-8 px-2.5 rounded-lg bg-white border border-black/[0.06] text-[12px] outline-none"
            />
            <input
              type="date"
              aria-label="Project deadline"
              value={projectDue}
              onChange={(e) => setProjectDue(e.target.value)}
              className="w-full h-8 px-2.5 rounded-lg bg-white border border-black/[0.06] text-[12px] outline-none"
            />
            <button type="submit" className={`${greenBtn} w-full justify-center`}>
              New Project
            </button>
          </form>
        )}
        <div className="flex-1 overflow-auto px-2 pb-3 space-y-1">
          {groups.map((group) => {
            const on = selected?.id === group.id;
            return (
              <button
                key={group.id}
                type="button"
                data-record={`project-${group.id}`}
                onClick={() => {
                  setSelectedKey(group.id);
                  setTab("overview");
                }}
                className={`w-full text-left rounded-xl px-2.5 py-2 ${on ? "bg-white shadow-sm border border-[#d7e6da]" : "hover:bg-black/[0.03]"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold truncate">{group.title}</span>
                  <span className="text-[11px] font-semibold text-[#1f6b45]">{group.pct}%</span>
                </div>
                <div className="mt-1.5 h-1 rounded-full bg-[#e7eee8] overflow-hidden">
                  <div className="h-full bg-[#1f6b45]" style={{ width: `${group.pct}%` }} />
                </div>
                <p className="text-[11px] text-[#8e8e93] mt-1 truncate">
                  {group.deadline ? `Due ${shortDate(group.deadline)}` : "No deadline"}
                  {` · ${group.linked.length} tasks · ${group.milestones.length} milestones`}
                </p>
              </button>
            );
          })}
          {!groups.length && (
            <p className="px-2 py-6 text-[12px] text-[#8e8e93]">No projects yet. Create one with New Project.</p>
          )}
        </div>
      </aside>
      <section className="flex-1 min-w-0 flex flex-col bg-[#f7f7f5]">
        {!selected ? (
          <p className="m-auto text-[13px] text-[#8e8e93]">Select a project.</p>
        ) : (
          <>
            <header className="px-4 pt-3 pb-2">
              <h2 className="text-[22px] font-semibold tracking-tight leading-none truncate">{selected.title}</h2>
              <p className="text-[12px] text-[#8e8e93] mt-1">
                {selected.pct}% complete
                {selected.deadline ? ` · Deadline ${shortDate(selected.deadline)}` : " · No deadline"}
              </p>
            </header>
            <div className="px-4 flex gap-1" role="tablist">
              {(
                [
                  ["overview", "Overview"],
                  ["tasks", "Tasks"],
                  ["activity", "Activity"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`h-8 px-3 rounded-t-lg text-[12px] font-semibold ${
                    tab === id ? "bg-white text-[#1f6b45]" : "text-[#6e6e73]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex-1 min-h-0 overflow-auto bg-white border-t border-black/[0.06] p-4">
              {tab === "overview" && (
                <div className="space-y-4 max-w-xl">
                  <div>
                    <div className="flex justify-between text-[12px] mb-1">
                      <span className="font-semibold">Progress</span>
                      <span>{selected.pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#e7eee8] overflow-hidden">
                      <div className="h-full bg-[#1f6b45]" style={{ width: `${selected.pct}%` }} />
                    </div>
                  </div>
                  <p className="text-[13px]">
                    <span className="text-[#8e8e93]">Deadline </span>
                    <span className="font-semibold">
                      {selected.deadline ? shortDate(selected.deadline) : "Not set"}
                    </span>
                  </p>
                  <p className="text-[13px]">
                    <span className="text-[#8e8e93]">Owner </span>
                    <span className="font-semibold">{owner}</span>
                  </p>
                  {selected.real ? (
                    <form onSubmit={saveDetails} className="space-y-2">
                      <label className="block text-[12px] text-[#8e8e93]">
                        Details
                        <textarea
                          value={details}
                          onChange={(e) => setDetails(e.target.value)}
                          className="mt-1 w-full h-16 px-2.5 py-2 rounded-lg bg-[#f6f6f4] text-[13px] text-[#1c1c1e] outline-none resize-none"
                        />
                      </label>
                      <label className="block text-[12px] text-[#8e8e93]">
                        Project deadline
                        <input
                          type="date"
                          value={detailDue}
                          onChange={(e) => setDetailDue(e.target.value)}
                          className="mt-1 h-8 px-2 rounded-lg bg-[#f6f6f4] text-[12px]"
                        />
                      </label>
                      <button type="submit" className={greenBtn}>Save details</button>
                    </form>
                  ) : (
                    <p className="text-[13px] text-[#6e6e73]">{selected.description}</p>
                  )}
                  <div>
                    <h3 className="text-[13px] font-semibold mb-2">Milestones</h3>
                    <ul className="space-y-1.5">
                      {selected.milestones.map((task) => (
                        <li key={task._id} className="flex items-center gap-2 text-[13px]">
                          <button
                            type="button"
                            aria-label={task.status === "DONE" ? "Mark milestone open" : "Mark milestone done"}
                            onClick={() => ws.toggleTask(task)}
                            className={`w-4 h-4 rounded-[4px] border inline-flex items-center justify-center ${
                              task.status === "DONE" ? "bg-[#1f6b45] border-[#1f6b45] text-white" : "border-[#c7c7cc]"
                            }`}
                          >
                            {task.status === "DONE" && <Check className="w-3 h-3" />}
                          </button>
                          <span className={task.status === "DONE" ? "line-through text-[#8e8e93]" : ""}>
                            {task.title}
                          </span>
                          <span className="ml-auto text-[11px] text-[#8e8e93]">
                            {parseDate(task.dueDate) ? shortDate(parseDate(task.dueDate) as Date) : "No date"}
                          </span>
                        </li>
                      ))}
                      {!selected.milestones.length && (
                        <li className="text-[12px] text-[#8e8e93]">No milestones yet.</li>
                      )}
                    </ul>
                    {selected.real && (
                    <form onSubmit={addMilestone} className="mt-2 flex flex-wrap gap-1.5">
                      <input
                        value={milestoneTitle}
                        onChange={(e) => setMilestoneTitle(e.target.value)}
                        placeholder="Milestone"
                        className="flex-1 min-w-[140px] h-8 px-2.5 rounded-lg bg-[#f6f6f4] text-[12px] outline-none"
                      />
                      <input
                        type="date"
                        aria-label="Milestone deadline"
                        value={milestoneDue}
                        onChange={(e) => setMilestoneDue(e.target.value)}
                        className="h-8 px-2 rounded-lg bg-[#f6f6f4] text-[12px]"
                      />
                      <button type="submit" className={greenBtn}>Add</button>
                    </form>
                    )}
                  </div>
                </div>
              )}
              {tab === "tasks" && (
                <div>
                  {selected.real && (
                  <form onSubmit={addLinkedTask} className="flex flex-wrap gap-1.5 mb-3">
                    <input
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      placeholder="Linked task"
                      className="flex-1 min-w-[160px] h-8 px-2.5 rounded-lg bg-[#f6f6f4] text-[12px] outline-none"
                    />
                    <input
                      type="date"
                      aria-label="Task deadline"
                      value={taskDue}
                      onChange={(e) => setTaskDue(e.target.value)}
                      className="h-8 px-2 rounded-lg bg-[#f6f6f4] text-[12px]"
                    />
                    <button type="submit" className={greenBtn}>Add task</button>
                  </form>
                  )}
                  <ul className="space-y-1">
                    {selected.linked.map((task) => (
                      <li key={task._id} className="flex items-center gap-2 rounded-xl px-2 py-2 hover:bg-[#f6f6f4]">
                        <button
                          type="button"
                          aria-label={task.status === "DONE" ? "Mark task open" : "Mark task done"}
                          onClick={() => ws.toggleTask(task)}
                          className={`w-4 h-4 rounded-[4px] border inline-flex items-center justify-center shrink-0 ${
                            task.status === "DONE" ? "bg-[#1f6b45] border-[#1f6b45] text-white" : "border-[#c7c7cc] bg-white"
                          }`}
                        >
                          {task.status === "DONE" && <Check className="w-3 h-3" />}
                        </button>
                        <span className={`text-[13px] font-medium truncate ${task.status === "DONE" ? "line-through text-[#8e8e93]" : ""}`}>
                          {task.title}
                        </span>
                        <span className={`ml-auto text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${priorityMeta(task.priority).className}`}>
                          {priorityMeta(task.priority).label}
                        </span>
                        <span className="text-[11px] text-[#8e8e93] shrink-0 w-[92px] text-right">
                          {parseDate(task.dueDate) ? shortDate(parseDate(task.dueDate) as Date) : "No date"}
                        </span>
                      </li>
                    ))}
                    {!selected.linked.length && (
                      <li className="text-[12px] text-[#8e8e93]">No linked tasks yet.</li>
                    )}
                  </ul>
                </div>
              )}
              {tab === "activity" && (
                <ul className="space-y-2">
                  {activity.map((item) => (
                    <li key={item.id} className="flex gap-3 text-[13px]">
                      <span className="w-1.5 h-1.5 mt-1.5 rounded-full bg-[#1f6b45] shrink-0" />
                      <span>
                        <span className="font-medium">{item.text}</span>
                        <span className="block text-[11px] text-[#8e8e93]">
                          {item.when.toLocaleString("en-GB", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </span>
                    </li>
                  ))}
                  {!activity.length && (
                    <li className="text-[12px] text-[#8e8e93]">No activity recorded yet.</li>
                  )}
                </ul>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

export function CalendarApp({ ws, query, calendarDate, setCalendarDate, focus, onOpenRecord, onNotice }: Props) {
  const [mode, setMode] = useState<"month" | "week" | "day" | "events">("month");
  const [cursor, setCursor] = useState(() => new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1));
  const [monthSlide, setMonthSlide] = useState<"prev" | "next" | "">("");
  const [hidden, setHidden] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);

  const shiftMonth = (delta: number) => {
    setMonthSlide(delta < 0 ? "prev" : "next");
    setCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
    window.setTimeout(() => setMonthSlide(""), 260);
  };
  const [title, setTitle] = useState("");
  const [eventLocation, setEventLocation] = useState("");
  const [category, setCategory] = useState("WORK");
  const [eventDate, setEventDate] = useState(() => isoDay(calendarDate));
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editStart, setEditStart] = useState("09:00");
  const [editEnd, setEditEnd] = useState("");
  const today = new Date();

  const openLinkedProject = (projectId: string | null | undefined, label: string) => {
    if (!projectId) {
      onNotice?.("This item is not in a project", false);
      return;
    }
    onOpenRecord?.(
      "projects",
      { token: Date.now(), kind: "project", key: `id:${projectId}` },
      `Opened ${label} in Projects`
    );
  };

  const deadlineActions = (task: TaskItem): OpenInAction[] => [
    {
      id: "tasks",
      label: "Open in Tasks",
      run: () =>
        onOpenRecord?.("tasks", { token: Date.now(), kind: "task", taskId: task._id }, "Opened this deadline in Tasks"),
    },
    {
      id: "projects",
      label: "Open in Projects",
      run: () => openLinkedProject(task.projectId, projectName(task)),
    },
  ];

  const eventActions = (
    projectId: string | null | undefined,
    sourceTaskId: string | null | undefined,
    location?: string
  ): OpenInAction[] => [
    ...(location
      ? [
          {
            id: "maps",
            label: "Open in Maps",
            run: () =>
              onOpenRecord?.(
                "maps",
                { token: Date.now(), kind: "maps", place: location },
                `Showing ${location} in Maps`
              ),
          },
        ]
      : []),
    {
      id: "tasks",
      label: "Open in Tasks",
      run: () => {
        if (!sourceTaskId) {
          onNotice?.("This event is not linked to a task", false);
          return;
        }
        onOpenRecord?.("tasks", { token: Date.now(), kind: "task", taskId: sourceTaskId }, "Opened the linked task");
      },
    },
    {
      id: "projects",
      label: "Open in Projects",
      run: () => openLinkedProject(projectId, ws.projects.find((item) => item._id === projectId)?.name || "project"),
    },
  ];

  const billLinks = (bill: BillItem): OpenInAction[] => [
    {
      id: "money",
      label: "Open in Money",
      run: () => {
        if (!ws.bills.some((item) => item._id === bill._id)) {
          onNotice?.("That bill reminder is no longer available", false);
          return;
        }
        onOpenRecord?.(
          "money",
          { token: Date.now(), kind: "bill", billId: bill._id },
          "Opened this reminder in Money"
        );
      },
    },
  ];

  useEffect(() => {
    if (!focus || focus.kind !== "new-event") return;
    setMode("month");
    setAdding(true);
    setTitle(focus.title);
    const day = isoDay(new Date());
    setEventDate(day);
    setCalendarDate(new Date());
  }, [focus, setCalendarDate]);

  useEffect(() => {
    if (!focus || focus.kind !== "calendar-task") return;
    const task = ws.tasks.find((item) => item._id === focus.taskId);
    const due = parseDate(task?.dueDate);
    if (!task || !due) {
      onNotice?.("This task has no deadline to show in Calendar", false);
      return;
    }
    setMode("month");
    setHighlightId(task._id);
    setEditingId(null);
    setCalendarDate(due);
  }, [focus, ws.tasks, setCalendarDate, onNotice]);

  useEffect(() => {
    if (!focus || focus.kind !== "calendar-event") return;
    const event = ws.events.find((item) => item._id === focus.eventId);
    const at = parseDate(event?.startsAt);
    if (!event || !at) {
      onNotice?.("That event is no longer on the calendar", false);
      return;
    }
    setMode("month");
    setHighlightId(`event-${event._id}`);
    setCalendarDate(at);
  }, [focus, ws.events, setCalendarDate, onNotice]);

  useEffect(() => {
    setCursor((prev) =>
      prev.getFullYear() === calendarDate.getFullYear() && prev.getMonth() === calendarDate.getMonth()
        ? prev
        : new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1)
    );
    setEventDate(isoDay(calendarDate));
  }, [calendarDate]);

  const sourcedTaskIds = new Set(ws.events.map((event) => event.sourceTaskId).filter((id): id is string => Boolean(id)));
  const chips = [
    ...ws.events.flatMap((event) => {
      const at = parseDate(event.startsAt);
      if (!at || hidden.includes((event.category || "PERSONAL").toUpperCase())) return [];
      if (!matches(query, event.title, event.category, event.description, "event")) return [];
      const locMatch = /location:\s*(.+)$/im.exec(event.description || "");
      const location = locMatch?.[1]?.trim() || "";
      return [{
        key: `event-${event._id}`,
        title: event.title,
        category: event.category,
        at,
        kindLabel: "Event",
        text: event.title,
        location,
        actions: eventActions(event.projectId, event.sourceTaskId, location),
        record: `cal-event-${event._id}`,
        eventId: event._id,
      }];
    }),
    ...ws.tasks.flatMap((task) => {
      if (sourcedTaskIds.has(task._id) || isCalendarEvent(task)) return [];
      const at = parseDate(task.dueDate);
      if (!at || hidden.includes((task.category || "PERSONAL").toUpperCase())) return [];
      if (!matches(query, task.title, task.category, "deadline")) return [];
      return [{
        key: task._id,
        title: task.title,
        category: task.category,
        at,
        kindLabel: "Task deadline",
        text: `Due · ${task.title}`,
        location: "",
        actions: deadlineActions(task),
        record: `cal-${task._id}`,
        eventId: null as string | null,
      }];
    }),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());

  const cells = monthMatrix(cursor.getFullYear(), cursor.getMonth());
  const eventsOn = (day: number) =>
    chips.filter((item) => item.at.getFullYear() === cursor.getFullYear() && item.at.getMonth() === cursor.getMonth() && item.at.getDate() === day);

  const billsOn = (day: number) =>
    ws.bills.filter((bill) => {
      const due = parseDay(bill.expiresOn);
      return due && due.getFullYear() === cursor.getFullYear() && due.getMonth() === cursor.getMonth() && due.getDate() === day;
    });

  const billsFor = (day: Date) =>
    ws.bills.filter((bill) => {
      const due = parseDay(bill.expiresOn);
      return due && sameDay(due, day);
    });

  const weekStart = startOfDay(calendarDate);
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    return d;
  });

  const onDay = (day: Date) => chips.filter((item) => sameDay(item.at, day));

  const beginEdit = (eventId: string) => {
    const event = ws.events.find((item) => item._id === eventId);
    const at = event ? parseDate(event.startsAt) : null;
    const end = event?.endsAt ? parseDate(event.endsAt) : null;
    if (!event || !at) return;
    const pad = (n: number) => String(n).padStart(2, "0");
    setEditingId(event._id);
    setEditTitle(event.title);
    setEditDate(isoDay(at));
    setEditStart(`${pad(at.getHours())}:${pad(at.getMinutes())}`);
    setEditEnd(end ? `${pad(end.getHours())}:${pad(end.getMinutes())}` : "");
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editTitle.trim()) return;
    const starts = new Date(`${editDate}T${editStart || "09:00"}`);
    const ends = editEnd ? new Date(`${editDate}T${editEnd}`) : null;
    if (Number.isNaN(starts.getTime()) || (ends && Number.isNaN(ends.getTime()))) {
      onNotice?.("Enter a valid event time", false);
      return;
    }
    if (ends && ends < starts) {
      onNotice?.("End time is before the start time", false);
      return;
    }
    const ok = await ws.updateEvent(editingId, {
      title: editTitle.trim(),
      startsAt: toLocalIso(starts),
      endsAt: ends ? toLocalIso(ends) : null,
    });
    onNotice?.(ok ? "Saved the event" : "Couldn't save this event", Boolean(ok));
    if (ok) setEditingId(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const starts = new Date(`${eventDate}T${startTime || "09:00"}`);
    const ends = endTime ? new Date(`${eventDate}T${endTime}`) : null;
    if (Number.isNaN(starts.getTime()) || (ends && Number.isNaN(ends.getTime()))) {
      onNotice?.("Enter a valid event time", false);
      return;
    }
    if (ends && ends < starts) {
      onNotice?.("End time is before the start time", false);
      return;
    }
    const id = await ws.createEvent({
      title: title.trim(),
      description: eventLocation.trim() ? `Location: ${eventLocation.trim()}` : "",
      category,
      startsAt: toLocalIso(starts),
      endsAt: ends ? toLocalIso(ends) : null,
    });
    if (!id) {
      onNotice?.("Couldn't create that event", false);
      return;
    }
    setCalendarDate(starts);
    setHighlightId(`event-${id}`);
    setTitle("");
    setEventLocation("");
    setAdding(false);
    onNotice?.("Created the event", true);
  };

  return (
    <div className="h-full flex min-h-0">
      <aside className="w-[188px] shrink-0 border-r border-black/[0.06] bg-[#fbfbfa] p-3 flex flex-col">
        <p className="text-[12px] font-semibold px-2 mb-2">My Calendar</p>
        {(
          [
            ["month", "Month"],
            ["week", "Week"],
            ["day", "Day"],
            ["events", "Events"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setMode(id)}
            className={`${sideBtn} ${mode === id ? "bg-[#1f6b45] text-white" : "text-[#3a3a3c] hover:bg-black/[0.04]"}`}
          >
            {label}
          </button>
        ))}
        <p className="text-[11px] font-semibold text-[#8e8e93] px-2 mt-4 mb-1">Calendars</p>
        {Object.entries({
          WORK: "Work",
          PERSONAL: "Personal",
          LEARNING: "Learning",
          FINANCE: "Finance",
        }).map(([id, label]) => {
          const meta = categoryMeta(id);
          const off = hidden.includes(id);
          return (
            <button
              key={id}
              type="button"
              onClick={() =>
                setHidden((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
              }
              className={`${sideBtn} text-[#3a3a3c]`}
            >
              <span
                className="w-3.5 h-3.5 rounded-[4px] inline-flex items-center justify-center text-white"
                style={{ background: off ? "#e5e5ea" : meta.color }}
              >
                {!off && <Check className="w-2.5 h-2.5" />}
              </span>
              {label}
            </button>
          );
        })}
      </aside>
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Previous month" className="w-7 h-7 rounded-lg hover:bg-black/[0.05]" onClick={() => shiftMonth(-1)}>
              <ChevronLeft className="w-4 h-4 mx-auto" />
            </button>
            <button type="button" aria-label="Next month" className="w-7 h-7 rounded-lg hover:bg-black/[0.05]" onClick={() => shiftMonth(1)}>
              <ChevronRight className="w-4 h-4 mx-auto" />
            </button>
            <h2 className="text-[20px] font-semibold">
              {cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg bg-[#ececea] p-0.5">
              {(["month", "week", "day"] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  className={`h-7 px-2.5 rounded-md text-[12px] font-semibold capitalize ${mode === id ? "bg-[#1f6b45] text-white" : "text-[#3a3a3c]"}`}
                >
                  {id}
                </button>
              ))}
            </div>
            <button type="button" className={greenBtn} onClick={() => setAdding((v) => !v)}>
              <Plus className="w-3.5 h-3.5" /> New Event
            </button>
          </div>
        </div>
        {adding && (
          <form onSubmit={submit} className="mx-4 mb-2 flex flex-wrap gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Event title" className="flex-1 min-w-[140px] h-9 px-3 rounded-lg bg-white border border-black/[0.06] text-[13px] outline-none" />
            <input value={eventLocation} onChange={(e) => setEventLocation(e.target.value)} placeholder="Location (optional)" className="w-[150px] h-9 px-2.5 rounded-lg bg-white border border-black/[0.06] text-[12px] outline-none" />
            <input type="date" aria-label="Event date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="h-9 px-2 rounded-lg bg-white border border-black/[0.06] text-[12px]" />
            <input type="time" aria-label="Start time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="h-9 px-2 rounded-lg bg-white border border-black/[0.06] text-[12px]" />
            <input type="time" aria-label="End time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="h-9 px-2 rounded-lg bg-white border border-black/[0.06] text-[12px]" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 px-2 rounded-lg bg-white border border-black/[0.06] text-[12px]">
              <option value="WORK">Work</option>
              <option value="PERSONAL">Personal</option>
              <option value="FINANCE">Finance</option>
              <option value="LEARNING">Learning</option>
            </select>
            <button type="submit" className={greenBtn}>Save</button>
          </form>
        )}
        {mode === "month" && (
          <div className="flex-1 min-h-0 px-3 pb-3 flex gap-3">
          <div className="flex-1 min-w-0 flex flex-col">
            <div className="grid grid-cols-7 text-[11px] font-semibold text-[#8e8e93] px-1 mb-1">
              {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((d) => (
                <div key={d} className="text-center">{d}</div>
              ))}
            </div>
            <div
              className={`flex-1 min-h-0 grid grid-cols-7 grid-rows-6 gap-px bg-[#ececec] rounded-xl overflow-hidden border border-[#ececec] pc-cal-surface pc-cal-grid ${
                monthSlide === "prev" ? "slide-prev" : monthSlide === "next" ? "slide-next" : ""
              }`}
            >
              {cells.map((day, i) => {
                const date = day ? new Date(cursor.getFullYear(), cursor.getMonth(), day) : null;
                const isToday = Boolean(date && sameDay(date, today));
                const selected = Boolean(date && sameDay(date, calendarDate));
                const ev = day ? eventsOn(day) : [];
                const dayBills = day ? billsOn(day) : [];
                const combinedCount = ev.length + dayBills.length;
                const shownEvents = dayBills.length > 0 ? ev.slice(0, 1) : ev.slice(0, 2);
                const shownBills = shownEvents.length >= 2 ? [] : dayBills.slice(0, 1);
                const shownTotal = shownEvents.length + shownBills.length;
                const hiddenCount = Math.max(0, combinedCount - shownTotal);
                return (
                  <div
                    key={i}
                    onClick={() => {
                      if (date) setCalendarDate(date);
                    }}
                    className={`pc-cal-cell bg-white text-left p-1 min-h-0 overflow-hidden flex flex-col ${selected ? "ring-2 ring-inset ring-[#1f6b45]" : ""} ${!day ? "opacity-45" : "cursor-pointer"}`}
                  >
                    {day && date && (
                      <>
                        <div className="shrink-0 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCalendarDate(date);
                            }}
                            className={`pc-day-cell relative inline-flex w-5 h-5 items-center justify-center rounded-full text-[11px] font-semibold ${
                              isToday ? "bg-[var(--pc-today)] text-white" : selected ? "bg-[var(--pc-accent)] text-white" : "text-[#1c1c1e]"
                            }`}
                          >
                            {!isToday && !selected && <span className="pc-day-hover" />}
                            <span className="relative z-[1]">{day}</span>
                          </button>
                          {hiddenCount > 0 && (
                            <span className="text-[9.5px] font-semibold text-[#8e8e93] pr-0.5">
                              +{hiddenCount}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex-1 min-h-0 overflow-hidden space-y-0.5">
                          {shownEvents.map((item) => {
                            const meta = categoryMeta(item.category);
                            return (
                              <div
                                key={item.key}
                                data-record={item.record}
                                className={`rounded overflow-hidden ${highlightId === item.key ? "ring-1 ring-[#1f6b45]" : ""}`}
                              >
                                <OpenInMenu compact actions={item.actions} ariaLabel={`Open ${item.title} in another app`}>
                                  <p className="truncate text-[10px] leading-[15px] font-semibold px-1 rounded" style={{ background: meta.soft, color: meta.color }}>
                                    {item.text}
                                  </p>
                                </OpenInMenu>
                              </div>
                            );
                          })}
                          {shownBills.map((bill) => (
                            <div key={bill._id} data-record={`cal-bill-${bill._id}`} className="rounded overflow-hidden">
                              <OpenInMenu compact actions={billLinks(bill)} ariaLabel={`Open ${bill.title} in Money`}>
                                <p className="truncate text-[10px] leading-[15px] font-semibold px-1 rounded bg-[#fff3c4] text-[#8a5a00]">
                                  Bill · {bill.title}
                                </p>
                              </OpenInMenu>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <aside className="w-[210px] shrink-0 rounded-xl bg-[#fbfbfa] border border-black/[0.05] p-3 overflow-auto" aria-label="Selected day">
            <p className="text-[11px] font-semibold text-[#8e8e93]">Agenda</p>
            <h3 className="text-[15px] font-semibold leading-tight mt-0.5">
              {calendarDate.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}
            </h3>
            <ul className="mt-3 space-y-2">
              {onDay(calendarDate).map((item) => {
                const meta = categoryMeta(item.category);
                return (
                  <li
                    key={item.key}
                    data-record={item.record}
                    className={`rounded-lg bg-white border px-2 py-1.5 ${highlightId === item.key ? "border-[#1f6b45] ring-2 ring-[#1f6b45]" : "border-black/[0.05]"}`}
                  >
                    <OpenInMenu actions={item.actions} ariaLabel={`Open ${item.title} in another app`}>
                      <p className="text-[10px] font-semibold" style={{ color: meta.color }}>
                        {item.kindLabel} · {meta.label}
                      </p>
                      <p className="text-[12px] font-semibold leading-snug">{item.title}</p>
                      {item.location && (
                        <p className="text-[10.5px] text-[#8e8e93] truncate">{item.location}</p>
                      )}
                    </OpenInMenu>
                    {item.eventId && (
                      <button type="button" className="mt-1 text-[11px] font-semibold text-[#1f6b45]" onClick={() => beginEdit(item.eventId as string)}>
                        Edit event
                      </button>
                    )}
                    {item.eventId && editingId === item.eventId && (
                      <form onSubmit={saveEdit} className="mt-1 space-y-1">
                        <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} aria-label="Event title" className="w-full h-7 px-2 rounded-md bg-[#f6f6f4] text-[12px] outline-none" />
                        <input type="date" aria-label="Event date" value={editDate} onChange={(e) => setEditDate(e.target.value)} className="w-full h-7 px-2 rounded-md bg-[#f6f6f4] text-[12px]" />
                        <input type="time" aria-label="Start time" value={editStart} onChange={(e) => setEditStart(e.target.value)} className="w-full h-7 px-2 rounded-md bg-[#f6f6f4] text-[12px]" />
                        <input type="time" aria-label="End time" value={editEnd} onChange={(e) => setEditEnd(e.target.value)} className="w-full h-7 px-2 rounded-md bg-[#f6f6f4] text-[12px]" />
                        <button type="submit" className={greenBtn}>Save event</button>
                      </form>
                    )}
                  </li>
                );
              })}
              {billsFor(calendarDate).map((bill) => (
                <li key={bill._id} data-record={`cal-bill-${bill._id}`} className="rounded-lg bg-white border border-black/[0.05] px-2 py-1.5">
                  <OpenInMenu actions={billLinks(bill)} ariaLabel={`Open ${bill.title} in Money`}>
                    <p className="text-[10px] font-semibold text-[#8a5a00]">Bill reminder</p>
                    <p className="text-[12px] font-semibold leading-snug">{bill.title}</p>
                  </OpenInMenu>
                </li>
              ))}
              {!onDay(calendarDate).length && !billsFor(calendarDate).length && (
                <li className="text-[12px] text-[#8e8e93]">Nothing scheduled. Use New Event to add one.</li>
              )}
            </ul>
          </aside>
          </div>
        )}
        {mode === "week" && (
          <div className="flex-1 overflow-auto grid grid-cols-7 gap-1 px-3 pb-3">
            {weekDays.map((day) => (
              <div key={isoDay(day)} className="min-h-[220px] rounded-xl bg-white border border-black/[0.05] p-1.5">
                <button type="button" onClick={() => setCalendarDate(day)} className={`text-[12px] font-semibold mb-1 ${sameDay(day, today) ? "text-[#1f6b45]" : ""}`}>
                  {day.toLocaleDateString("en-US", { weekday: "short", day: "numeric" })}
                </button>
                {chips
                  .filter((item) => sameDay(item.at, day))
                  .map((item) => (
                    <div key={item.key} data-record={item.record} className="mb-1">
                      <OpenInMenu compact actions={item.actions} ariaLabel={`Open ${item.title} in another app`}>
                        <p className="text-[10px] font-semibold rounded px-1 py-0.5 truncate" style={{ background: categoryMeta(item.category).soft, color: categoryMeta(item.category).color }}>
                          {item.title}
                        </p>
                      </OpenInMenu>
                    </div>
                  ))}
              </div>
            ))}
          </div>
        )}
        {(mode === "day" || mode === "events") && (
          <div className="flex-1 overflow-auto px-4 pb-4 space-y-1.5">
            {(mode === "day" ? chips.filter((item) => sameDay(item.at, calendarDate)) : chips).map((item) => {
              const meta = categoryMeta(item.category);
              return (
                <div
                  key={item.key}
                  data-record={item.record}
                  className={`rounded-xl bg-white border px-3 py-2 ${highlightId === item.key ? "border-[#1f6b45]" : "border-black/[0.05]"}`}
                >
                  <OpenInMenu className="flex items-center gap-3" actions={item.actions} ariaLabel={`Open ${item.title} in another app`}>
                    <button type="button" onClick={() => setCalendarDate(item.at)} className="min-w-0 flex-1 text-left flex items-center gap-3">
                      <span className="w-2 h-8 rounded-full shrink-0" style={{ background: meta.color }} />
                      <span className="min-w-0">
                        <span className="block text-[13px] font-semibold truncate">{item.title}</span>
                        <span className="block text-[11px] text-[#8e8e93]">
                          {item.kindLabel}
                          {` · ${item.at.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}`}
                        </span>
                      </span>
                    </button>
                  </OpenInMenu>
                  {item.eventId && (
                    <button
                      type="button"
                      className="mt-1 text-[11px] font-semibold text-[#1f6b45]"
                      onClick={() => {
                        setMode("month");
                        setCalendarDate(item.at);
                        beginEdit(item.eventId as string);
                      }}
                    >
                      Edit event
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

type MoneySection = "overview" | "transactions" | "budgets" | "bills" | "debts" | "savings";
type SpendBucket = "Essentials" | "Lifestyle" | "Other";
type SampleTx = {
  id: string;
  title: string;
  amount: number;
  type: "EXPENSE" | "INCOME";
  category: string;
  bucket: SpendBucket;
  when: string;
  sort: number;
};

const SAMPLE_TX: SampleTx[] = [
  { id: "grocery", title: "Grocery Mart", amount: 1240, type: "EXPENSE", category: "Groceries", bucket: "Essentials", when: "Sun, 13 Dec 2026", sort: 9 },
  { id: "bistro", title: "The Green Bistro", amount: 780, type: "EXPENSE", category: "Food", bucket: "Lifestyle", when: "Sat, 12 Dec 2026", sort: 8 },
  { id: "cinema", title: "Cinema", amount: 610, type: "EXPENSE", category: "Entertainment", bucket: "Lifestyle", when: "Fri, 11 Dec 2026", sort: 7 },
  { id: "pharmacy", title: "Pharmacy", amount: 450, type: "EXPENSE", category: "Other", bucket: "Other", when: "Thu, 10 Dec 2026", sort: 6 },
  { id: "shopping", title: "Weekend shopping", amount: 1000, type: "EXPENSE", category: "Shopping", bucket: "Lifestyle", when: "Wed, 9 Dec 2026", sort: 5 },
  { id: "gift", title: "House gift", amount: 1350, type: "EXPENSE", category: "Other", bucket: "Other", when: "Tue, 8 Dec 2026", sort: 4 },
  { id: "metro", title: "Metro card", amount: 680, type: "EXPENSE", category: "Travel", bucket: "Essentials", when: "Mon, 7 Dec 2026", sort: 3 },
  { id: "rent", title: "Rent", amount: 3200, type: "EXPENSE", category: "Rent", bucket: "Essentials", when: "Mon, 1 Dec 2026", sort: 2 },
  { id: "salary", title: "Salary", amount: 48000, type: "INCOME", category: "Income", bucket: "Other", when: "Mon, 1 Dec 2026", sort: 1 },
];

const SAMPLE_BUDGETS: Array<{ label: SpendBucket; limit: number }> = [
  { label: "Essentials", limit: 8000 },
  { label: "Lifestyle", limit: 4000 },
  { label: "Other", limit: 2500 },
];

const SAMPLE_BILLS = [
  { id: "emi", title: "Home loan EMI", kind: "EMI", due: "Due 25 Dec", amount: 4500 },
  { id: "power", title: "Electricity", kind: "Bill", due: "Due 20 Dec", amount: 1860 },
  { id: "mobile", title: "Mobile plan", kind: "Bill", due: "Due 18 Dec", amount: 699 },
];

const SAMPLE_DEBTS = [
  { id: "card", title: "Credit card", remaining: 6400, total: 12000 },
  { id: "edu", title: "Education loan", remaining: 18500, total: 40000 },
];

const SAMPLE_GOALS = [
  { id: "emergency", title: "Emergency fund", saved: 24000, target: 50000 },
  { id: "laptop", title: "New laptop", saved: 8500, target: 20000 },
];

const SPEND_COLORS: Record<SpendBucket, string> = {
  Essentials: "#1f6b45",
  Lifestyle: "#c4b4e4",
  Other: "#e7b3c0",
};

function rupee(amount: number, signed = false) {
  const abs = `₹${Math.abs(amount).toLocaleString("en-IN")}`;
  if (!signed) return abs;
  return `${amount < 0 ? "−" : "+"}${abs}`;
}

function spendBucket(category: string, type: "EXPENSE" | "INCOME"): SpendBucket {
  if (type === "INCOME") return "Other";
  const key = category.toLowerCase();
  if (["groceries", "rent", "travel", "bills", "emi"].includes(key)) return "Essentials";
  if (["food", "shopping", "entertainment"].includes(key)) return "Lifestyle";
  return "Other";
}

export function MoneyApp({ ws, query, focus, onNotice }: Props) {
  const [section, setSection] = useState<MoneySection>("overview");
  const [hidden, setHidden] = useState(false);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [category, setCategory] = useState("Groceries");
  const [rows, setRows] = useState<SampleTx[]>(SAMPLE_TX);
  const [balance, setBalance] = useState(14190);
  const [billId, setBillId] = useState<string | null>(null);

  useEffect(() => {
    if (!focus || focus.kind !== "new-tx") return;
    setSection("transactions");
    setAdding(true);
    setTitle(focus.title);
  }, [focus]);

  useEffect(() => {
    if (!focus || focus.kind !== "bill") return;
    const bill = ws.bills.find((item) => item._id === focus.billId);
    if (!bill) {
      onNotice?.("That bill reminder is no longer available", false);
      return;
    }
    setSection("bills");
    setBillId(bill._id);
  }, [focus, ws.bills, onNotice]);

  useEffect(() => {
    if (!billId || section !== "bills") return;
    document.querySelector(`[data-record="bill-${billId}"]`)?.scrollIntoView({ block: "nearest" });
  }, [billId, section, ws.bills]);

  const listed = rows
    .filter((tx) => matches(query, tx.title, tx.category, tx.bucket))
    .sort((a, b) => b.sort - a.sort);
  const spent = rows.filter((tx) => tx.type === "EXPENSE").reduce((sum, tx) => sum + tx.amount, 0);
  const buckets = { Essentials: 0, Lifestyle: 0, Other: 0 };
  for (const tx of rows) {
    if (tx.type === "EXPENSE") buckets[tx.bucket] += tx.amount;
  }
  const segments = (Object.keys(buckets) as SpendBucket[])
    .filter((label) => buckets[label] > 0)
    .map((label) => ({ label, value: buckets[label], color: SPEND_COLORS[label] }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(amount);
    if (!title.trim() || !value) return;
    const next: SampleTx = {
      id: `sample-${Date.now()}`,
      title: title.trim(),
      amount: value,
      type,
      category,
      bucket: spendBucket(category, type),
      when: "Today",
      sort: Date.now(),
    };
    setRows((prev) => [next, ...prev]);
    setBalance((prev) => prev + (type === "EXPENSE" ? -value : value));
    setTitle("");
    setAmount("");
    setAdding(false);
  };

  const nav: Array<[MoneySection, string]> = [
    ["overview", "Overview"],
    ["transactions", "Transactions"],
    ["budgets", "Budgets"],
    ["bills", "Bills & EMIs"],
    ["debts", "Debts"],
    ["savings", "Savings Goals"],
  ];

  const addButton = (
    <button type="button" className={greenBtn} onClick={() => setAdding((open) => !open)}>
      <Plus className="w-3.5 h-3.5" /> Add Transaction
    </button>
  );

  const addForm = adding ? (
    <form onSubmit={submit} className="mb-3 grid grid-cols-2 gap-2">
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="h-9 px-3 rounded-lg bg-white border border-black/[0.06] text-[13px] outline-none col-span-2" />
      <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount in ₹" inputMode="decimal" className="h-9 px-3 rounded-lg bg-white border border-black/[0.06] text-[13px] outline-none" />
      <select value={type} onChange={(e) => setType(e.target.value as "EXPENSE" | "INCOME")} className="h-9 px-2 rounded-lg bg-white border border-black/[0.06] text-[12px]">
        <option value="EXPENSE">Expense</option>
        <option value="INCOME">Income</option>
      </select>
      <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 px-2 rounded-lg bg-white border border-black/[0.06] text-[12px] col-span-2">
        {["Groceries", "Food", "Rent", "Travel", "Bills", "EMI", "Shopping", "Entertainment", "Other", "Income"].map((item) => (
          <option key={item}>{item}</option>
        ))}
      </select>
      <button type="submit" className={`${greenBtn} col-span-2 justify-center`}>Save sample entry</button>
    </form>
  ) : null;

  return (
    <div className="h-full flex min-h-0">
      <aside className="w-[176px] shrink-0 border-r border-black/[0.06] bg-[#fbfbfa] p-3 space-y-0.5">
        {nav.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`${sideBtn} ${section === id ? "bg-[#1f6b45] text-white" : "text-[#3a3a3c] hover:bg-black/[0.04]"}`}
          >
            {label}
          </button>
        ))}
      </aside>
      <div className="flex-1 min-w-0 overflow-auto p-4">
        <p className="text-[11px] font-semibold text-[#8e8e93] mb-3">Illustrative sample — not linked to an account</p>
        {section === "overview" && (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[12px] text-[#8e8e93] font-medium">Available Balance</p>
                <p className="text-[32px] font-semibold tracking-tight text-[#1f6b45] leading-tight tabular-nums">
                  {hidden ? "₹••••" : rupee(balance)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setHidden((v) => !v)} className="text-[12px] font-semibold text-[#1f6b45]">
                  {hidden ? "Show" : "Hide"}
                </button>
                {addButton}
              </div>
            </div>
            {addForm}
            <div className="flex items-center gap-5">
              <DonutChart
                segments={segments.length ? segments : [{ value: 1, color: "#e7eee8", label: "None" }]}
                size={132}
                stroke={16}
                centerPrimary={rupee(spent)}
                centerSecondary="Spent"
              />
              <div className="space-y-1.5 text-[12px]">
                <p className="font-semibold text-[#8e8e93]">This Month</p>
                {segments.map((item) => (
                  <p key={item.label} className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full" style={{ background: item.color }} />
                    <span className="text-[#3a3a3c] w-20">{item.label}</span>
                    <span className="font-semibold tabular-nums">{rupee(item.value)}</span>
                  </p>
                ))}
              </div>
            </div>
            <div>
              <p className="text-[13px] font-semibold mb-2">Recent Transactions</p>
              <ul className="space-y-1">
                {listed.slice(0, 4).map((tx) => (
                  <li key={tx.id} className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 border border-black/[0.04]">
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold truncate">{tx.title}</span>
                      <span className="block text-[11px] text-[#8e8e93]">{tx.when} · {tx.category}</span>
                    </span>
                    <span className={`text-[13px] font-semibold tabular-nums ${tx.type === "EXPENSE" ? "text-[#1c1c1e]" : "text-[#1f6b45]"}`}>
                      {rupee(tx.type === "EXPENSE" ? -tx.amount : tx.amount, true)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        {section === "transactions" && (
          <div>
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-[20px] font-semibold">Transactions</h2>
              {addButton}
            </div>
            {addForm}
            <ul className="space-y-1">
              {listed.map((tx) => (
                <li key={tx.id} className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 border border-black/[0.04]">
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold truncate">{tx.title}</span>
                    <span className="block text-[11px] text-[#8e8e93]">{tx.when} · {tx.category}</span>
                  </span>
                  <span className={`text-[13px] font-semibold tabular-nums ${tx.type === "EXPENSE" ? "text-[#1c1c1e]" : "text-[#1f6b45]"}`}>
                    {rupee(tx.type === "EXPENSE" ? -tx.amount : tx.amount, true)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {section === "budgets" && (
          <div className="space-y-3">
            <h2 className="text-[20px] font-semibold">Budgets</h2>
            {SAMPLE_BUDGETS.map((item) => {
              const used = buckets[item.label];
              const pct = Math.min(100, Math.round((used / item.limit) * 100));
              return (
                <div key={item.label} className="rounded-xl bg-white border border-black/[0.05] px-3 py-2.5">
                  <div className="flex justify-between text-[13px] mb-1">
                    <span className="font-semibold">{item.label}</span>
                    <span className="tabular-nums">{rupee(used)} of {rupee(item.limit)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#e7eee8] overflow-hidden">
                    <div className="h-full bg-[#1f6b45]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {section === "bills" && (
          <div className="space-y-4">
            <div>
              <h2 className="text-[20px] font-semibold mb-1">Bills & EMIs</h2>
              <p className="text-[12px] text-[#8e8e93] mb-3">Reminders from your bills. The list below them is sample content.</p>
              <ul className="space-y-1.5">
                {ws.bills.filter((bill) => matches(query, bill.title, bill.category, bill.reminderStatus)).map((bill) => (
                  <li
                    key={bill._id}
                    data-record={`bill-${bill._id}`}
                    className={`rounded-xl bg-white border px-3 py-2 flex justify-between gap-3 ${
                      billId === bill._id ? "border-[#1f6b45] ring-2 ring-[#1f6b45]" : "border-black/[0.05]"
                    }`}
                  >
                    <span>
                      <span className="block text-[13px] font-semibold">{bill.title}</span>
                      <span className="text-[11px] text-[#8e8e93]">
                        {bill.reminderStatus === "EXPIRED"
                          ? "Expired"
                          : bill.reminderStatus === "ABOUT_TO_EXPIRE"
                            ? "Due soon"
                            : "Active"}
                        {bill.expiresOn ? ` · ${bill.expiresOn}` : ""}
                      </span>
                    </span>
                    <span className="text-[13px] font-semibold tabular-nums">{rupee(bill.amount || 0)}</span>
                  </li>
                ))}
                {!ws.bills.length && <li className="text-[13px] text-[#8e8e93]">No bill reminders yet.</li>}
              </ul>
            </div>
            <div>
            <h3 className="text-[13px] font-semibold text-[#8e8e93] mb-2">Sample bills</h3>
            <ul className="space-y-1.5">
              {SAMPLE_BILLS.filter((bill) => matches(query, bill.title, bill.kind)).map((bill) => (
                <li key={bill.id} className="rounded-xl bg-white border border-black/[0.05] px-3 py-2 flex justify-between gap-3">
                  <span>
                    <span className="block text-[13px] font-semibold">{bill.title}</span>
                    <span className="text-[11px] text-[#8e8e93]">{bill.kind} · {bill.due}</span>
                  </span>
                  <span className="text-[13px] font-semibold tabular-nums">{rupee(bill.amount)}</span>
                </li>
              ))}
            </ul>
            </div>
          </div>
        )}
        {section === "debts" && (
          <div>
            <h2 className="text-[20px] font-semibold mb-3">Debts</h2>
            <ul className="space-y-1.5">
              {SAMPLE_DEBTS.filter((debt) => matches(query, debt.title)).map((debt) => (
                <li key={debt.id} className="rounded-xl bg-white border border-black/[0.05] px-3 py-2">
                  <div className="flex justify-between gap-3">
                    <span className="text-[13px] font-semibold">{debt.title}</span>
                    <span className="text-[13px] font-semibold tabular-nums">{rupee(debt.remaining)} left</span>
                  </div>
                  <p className="text-[11px] text-[#8e8e93] mt-0.5">of {rupee(debt.total)}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
        {section === "savings" && (
          <div className="space-y-3">
            <h2 className="text-[20px] font-semibold">Savings Goals</h2>
            {SAMPLE_GOALS.filter((goal) => matches(query, goal.title)).map((goal) => {
              const pct = Math.min(100, Math.round((goal.saved / goal.target) * 100));
              return (
                <article key={goal.id} className="rounded-xl bg-white border border-black/[0.05] px-3 py-2.5">
                  <div className="flex justify-between text-[13px] mb-1">
                    <span className="font-semibold">{goal.title}</span>
                    <span className="tabular-nums">{rupee(goal.saved)} of {rupee(goal.target)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#e7eee8] overflow-hidden">
                    <div className="h-full bg-[#1f6b45]" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="text-[11px] text-[#8e8e93] mt-1">{pct}% saved</p>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

const NOTE_CATEGORIES = ["WORK", "PERSONAL", "LEARNING", "FINANCE"];

export function NotesApp({ ws, query, focus, onOpenRecord, onNotice }: Props) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const rows = ws.notes.filter((n) => matches(query, n.title, n.content));

  const openNoteTab = (id: string) => {
    setOpenTabs((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setSelectedId(id);
  };

  const closeNoteTab = (id: string) => {
    setOpenTabs((prev) => {
      const idx = prev.indexOf(id);
      if (idx < 0) return prev;
      const next = prev.filter((item) => item !== id);
      if (selectedId === id) {
        const neighbour = next[idx] ?? next[idx - 1] ?? null;
        setSelectedId(neighbour);
      }
      return next;
    });
  };

  const openNoteInTasks = async (note: NoteItem) => {
    if (busyId) return;
    const existing = taskLinkedToNote(ws.tasks, note._id);
    if (existing) {
      onOpenRecord?.(
        "tasks",
        { token: Date.now(), kind: "task", taskId: existing._id },
        "Opened the task from this note"
      );
      return;
    }
    setBusyId(note._id);
    try {
      const category = NOTE_CATEGORIES.includes((note.category || "").toUpperCase())
        ? (note.category || "PERSONAL").toUpperCase()
        : "PERSONAL";
      const id = await ws.createTask({
        title: note.title.trim() || "Untitled note",
        description: note.content || "",
        category,
        priority: "MEDIUM",
        tags: [noteLinkTag(note._id)],
      });
      if (!id) {
        onNotice?.("Couldn't create a task from this note", false);
        return;
      }
      onOpenRecord?.(
        "tasks",
        { token: Date.now(), kind: "task", taskId: id },
        "Created a task from this note"
      );
    } catch {
      onNotice?.("Couldn't create a task from this note", false);
    } finally {
      setBusyId(null);
    }
  };

  useEffect(() => {
    if (!focus || (focus.kind !== "note" && focus.kind !== "new-note")) return;
    if (focus.kind === "new-note") {
      setSelectedId(null);
      setTitle(focus.title);
      setContent("");
      return;
    }
    setOpenTabs((prev) => (prev.includes(focus.noteId) ? prev : [...prev, focus.noteId]));
    setSelectedId(focus.noteId);
  }, [focus]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const ok = await ws.createNote(title.trim(), content.trim());
    if (ok) {
      setTitle("");
      setContent("");
    }
  };

  const activeNote = selectedId ? ws.notes.find((n) => n._id === selectedId) || null : null;

  return (
    <div className="h-full flex flex-col min-h-0">
      <div
        role="tablist"
        aria-label="Open note tabs"
        className="pc-tabbar shrink-0 flex items-center px-2 gap-0.5 border-b border-black/[0.08]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedId === null}
          onClick={() => setSelectedId(null)}
          className={`pc-tab max-w-[140px] ${selectedId === null ? "active" : ""}`}
        >
          <span className="truncate text-[11.5px] font-medium">All Notes</span>
        </button>
        {openTabs.map((tabId) => {
          const note = ws.notes.find((n) => n._id === tabId);
          if (!note) return null;
          const active = selectedId === tabId;
          return (
            <div
              key={tabId}
              role="tab"
              aria-selected={active}
              tabIndex={0}
              onClick={() => setSelectedId(tabId)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelectedId(tabId);
                }
              }}
              className={`pc-tab group ${active ? "active" : ""}`}
            >
              <span className="truncate text-[11.5px] font-medium flex-1">
                {note.title || "Untitled note"}
              </span>
              <button
                type="button"
                aria-label={`Close ${note.title || "note"} tab`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  closeNoteTab(tabId);
                }}
                className="pc-tab-close inline-flex items-center justify-center w-4 h-4 rounded hover:bg-black/10"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          );
        })}
        <button
          type="button"
          aria-label="New note"
          onClick={() => setSelectedId(null)}
          className="ml-auto w-6 h-6 rounded-md inline-flex items-center justify-center text-[#6e6e73] hover:bg-black/[0.06] shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
      {activeNote ? (
        <div className="flex-1 min-h-0 flex flex-col p-4 overflow-auto">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <h2 className="text-[20px] font-semibold">{activeNote.title || "Untitled note"}</h2>
              <p className="text-[11px] text-[#8e8e93] mt-0.5">{activeNote.category || "GENERAL"}</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                className={greenBtn}
                onClick={() => void openNoteInTasks(activeNote)}
              >
                Open in Tasks
              </button>
              <button
                type="button"
                className="h-8 px-2.5 rounded-lg border border-black/[0.08] text-[12px] font-medium hover:bg-black/[0.04]"
                onClick={() => closeNoteTab(activeNote._id)}
              >
                Back to All Notes
              </button>
            </div>
          </div>
          <div className="flex-1 rounded-2xl bg-white border border-black/[0.05] p-4 text-[13.5px] leading-relaxed whitespace-pre-wrap">
            {activeNote.content || "No content."}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0 p-4">
          <h2 className="text-[22px] font-semibold mb-3">Notes</h2>
          <form onSubmit={submit} className="mb-3 space-y-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="w-full h-9 px-3 rounded-lg bg-white border border-black/[0.06] text-[13px] outline-none" />
            <textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder="Write a note" className="w-full h-16 px-3 py-2 rounded-lg bg-white border border-black/[0.06] text-[13px] outline-none resize-none" />
            <button type="submit" className={greenBtn}>Save note</button>
          </form>
          <ul className="flex-1 overflow-auto space-y-1.5">
            {rows.map((note) => (
              <li
                key={note._id}
                data-record={`note-${note._id}`}
                className={`pc-note rounded-xl px-3 py-2 ${
                  selectedId === note._id ? "bg-[#fff3c4] border border-[#e4c56a]" : "bg-[#fff8e8] border border-[#f0e2b8]"
                }`}
              >
                <OpenInMenu
                  className="flex items-start gap-2"
                  actions={[{ id: "tasks", label: "Open in Tasks", run: () => void openNoteInTasks(note) }]}
                  ariaLabel={`Open ${note.title || "note"} in Tasks`}
                >
                  <button type="button" onClick={() => openNoteTab(note._id)} className="min-w-0 flex-1 text-left">
                    <p className="text-[13px] font-semibold">{note.title}</p>
                    {note.content && <p className="text-[12px] text-[#6e6e73] mt-0.5 line-clamp-3">{note.content}</p>}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${note.title || "note"}`}
                    className="shrink-0 w-7 h-7 rounded-md text-[#b4233a] hover:bg-[#fdecee] inline-flex items-center justify-center"
                    onClick={async () => {
                      if (!window.confirm(`Delete “${note.title || "this note"}”?`)) return;
                      const ok = await ws.deleteNote(note._id);
                      if (ok) {
                        closeNoteTab(note._id);
                        onNotice?.("Note deleted");
                      } else {
                        onNotice?.("Could not delete that note", false);
                      }
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </OpenInMenu>
              </li>
            ))}
            {!rows.length && <li className="text-[13px] text-[#8e8e93]">No notes yet.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

export function HabitsApp({ ws, query }: Props) {
  const [name, setName] = useState("");
  const today = isoDay(new Date());
  const rows = ws.habits.filter((h) => matches(query, h.name));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const ok = await ws.createHabit(name.trim());
    if (ok) setName("");
  };
  return (
    <div className="h-full flex flex-col min-h-0 p-4">
      <h2 className="text-[22px] font-semibold mb-3">Habits</h2>
      <form onSubmit={submit} className="flex gap-2 mb-3">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New habit" className="flex-1 h-9 px-3 rounded-lg bg-white border border-black/[0.06] text-[13px] outline-none" />
        <button type="submit" className={greenBtn}>Add</button>
      </form>
      <ul className="flex-1 overflow-auto space-y-2">
        {rows.map((habit) => {
          const done = (habit.completedDates || []).includes(today);
          return (
            <li key={habit._id} className="rounded-2xl bg-white border border-black/[0.05] px-3 py-3 flex items-center gap-3">
              <button
                type="button"
                onClick={() => ws.toggleHabit(habit, today)}
                className={`w-8 h-8 rounded-full inline-flex items-center justify-center ${done ? "bg-[#1f6b45] text-white" : "bg-[#e7f4ec] text-[#1f6b45]"}`}
                aria-label={done ? "Undo today" : "Mark today"}
              >
                <Check className="w-4 h-4" />
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold truncate">{habit.name}</p>
                <p className="text-[12px] text-[#8e8e93]">{habit.streak || 0} day streak</p>
              </div>
            </li>
          );
        })}
        {!rows.length && <li className="text-[13px] text-[#8e8e93]">No habits yet.</li>}
      </ul>
    </div>
  );
}

export function GrowthApp({ ws, query }: Props) {
  const goals = ws.goals.filter((g) => matches(query, g.title, g.platformOrCourse));
  const jobs = ws.jobs.filter((j) => matches(query, j.company, j.role, j.status));
  return (
    <div className="h-full overflow-auto p-4 space-y-4">
      <h2 className="text-[22px] font-semibold">Growth</h2>
      <section>
        <h3 className="text-[13px] font-semibold text-[#8e8e93] mb-2">Learning</h3>
        <div className="space-y-2">
          {goals.map((goal) => {
            const pct = Number(goal.progressPercentage || 0);
            return (
              <article key={goal._id} className="rounded-2xl bg-white border border-black/[0.05] px-3 py-3">
                <div className="flex justify-between gap-2">
                  <p className="text-[14px] font-semibold">{goal.title}</p>
                  <span className="text-[12px] font-semibold text-[#1f6b45]">{pct}%</span>
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-[#e7eee8] overflow-hidden">
                  <div className="h-full bg-[#1f6b45]" style={{ width: `${Math.min(100, pct)}%` }} />
                </div>
              </article>
            );
          })}
          {!goals.length && <p className="text-[13px] text-[#8e8e93]">No learning goals yet.</p>}
        </div>
      </section>
      <section>
        <h3 className="text-[13px] font-semibold text-[#8e8e93] mb-2">Career</h3>
        <ul className="space-y-1.5">
          {jobs.map((job) => (
            <li key={job._id} className="rounded-xl bg-white border border-black/[0.05] px-3 py-2">
              <p className="text-[13px] font-semibold">{job.role}</p>
              <p className="text-[12px] text-[#8e8e93]">{job.company} · {job.status}</p>
            </li>
          ))}
          {!jobs.length && <li className="text-[13px] text-[#8e8e93]">No applications yet.</li>}
        </ul>
      </section>
    </div>
  );
}

export { NivaApp } from "./PcNiva";

export function SettingsApp({ ws, onLogout }: Props) {
  const { setEnabled, look, setLook } = usePcDesktop();
  const { user } = useAuth();
  const isSuperAdmin = Boolean(user?.isSuperAdmin);
  const [learningProject, setLearningProject] = useState(false);
  const [section, setSection] = useState<"appearance" | "wallpaper" | "dock" | "notifications" | "account" | "privacy">("appearance");
  const [userName, setUserName] = useState(ws.settings.userName || "");
  const [note, setNote] = useState("");

  useEffect(() => {
    setUserName(ws.settings.userName || "");
  }, [ws.settings.userName]);

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await ws.saveSettings({
      userName: userName.trim(),
      currency: ws.settings.currency || "₹",
      monthlyIncome: Number(ws.settings.monthlyIncome || 0),
      monthlyEmiCommitment: Number(ws.settings.monthlyEmiCommitment || 0),
      savingsTarget: Number(ws.settings.savingsTarget || 0),
      timezone: ws.settings.timezone || "Asia/Kolkata",
    });
    setNote(ok ? "Name updated on the desktop" : "Could not save");
  };

  const nav = [
    ["appearance", "Appearance"],
    ["wallpaper", "Wallpaper"],
    ["dock", "Dock"],
    ["notifications", "Notifications"],
    ["account", "Account"],
    ["privacy", "Privacy"],
  ] as const;

  return (
    <div className="h-full flex min-h-0">
      <aside className="w-[196px] shrink-0 border-r border-black/[0.06] bg-[#fbfbfa] p-3">
        <p className="px-2 pb-2 text-[11px] font-semibold tracking-wide text-[#8e8e93]">Dayflow</p>
        {nav.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`${sideBtn} ${section === id ? "bg-[#1f6b45] text-white" : "text-[#3a3a3c] hover:bg-black/[0.04]"}`}
          >
            {label}
          </button>
        ))}
      </aside>
      <div className="flex-1 min-w-0 overflow-auto p-5">
        {section === "appearance" && (
          <div>
            <h2 className="text-[22px] font-semibold">Appearance</h2>
            <p className="text-[12px] text-[#8e8e93] mt-1 mb-4">Light or dark changes the menu bar, windows, and widgets.</p>
            <div className="flex gap-3">
              {(["light", "dark"] as const).map((mode) => {
                const on = look.appearance === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setLook({ appearance: mode })}
                    className={`w-[150px] rounded-2xl border p-2 text-left ${on ? "border-[#1f6b45] ring-2 ring-[#1f6b45]" : "border-black/[0.08]"}`}
                  >
                    <span className={`block h-16 rounded-xl overflow-hidden border border-black/10 ${mode === "dark" ? "bg-[#1c1c1e]" : "bg-[#f4f4f2]"}`}>
                      <span className={`block h-3 ${mode === "dark" ? "bg-[#2c2c2e]" : "bg-white"}`} />
                      <span className={`block mx-2 mt-2 h-6 rounded-md ${mode === "dark" ? "bg-[#3a3a3c]" : "bg-white"}`} />
                    </span>
                    <span className="block text-[13px] font-semibold mt-2 capitalize">{mode}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {section === "wallpaper" && (
          <div>
            <h2 className="text-[22px] font-semibold">Wallpaper</h2>
            <p className="text-[12px] text-[#8e8e93] mt-1 mb-4">The preview you pick becomes the desktop background.</p>
            <div className="grid grid-cols-3 gap-3">
              {WALLPAPERS.map((paper) => {
                const on = look.wallpaper === paper.id;
                return (
                  <button
                    key={paper.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setLook({ wallpaper: paper.id })}
                    className={`rounded-2xl overflow-hidden border text-left ${on ? "border-[#1f6b45] ring-2 ring-[#1f6b45]" : "border-black/[0.08]"}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={paper.src} alt="" className="h-20 w-full object-cover" />
                    <span className="block px-2 py-1.5 text-[12px] font-semibold">{paper.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {section === "dock" && (
          <div>
            <h2 className="text-[22px] font-semibold">Dock</h2>
            <p className="text-[12px] text-[#8e8e93] mt-1 mb-4">Icon size applies to the dock on the desktop.</p>
            <div className="flex gap-2">
              {(
                [
                  ["compact", "Compact"],
                  ["regular", "Regular"],
                  ["large", "Large"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={look.dockSize === id}
                  onClick={() => setLook({ dockSize: id })}
                  className={`h-9 px-3 rounded-lg text-[13px] font-semibold ${look.dockSize === id ? "bg-[#1f6b45] text-white" : "bg-white border border-black/[0.08]"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        {section === "notifications" && (
          <div className="max-w-md">
            <h2 className="text-[22px] font-semibold">Notifications</h2>
            <p className="text-[12px] text-[#8e8e93] mt-1 mb-4">Alerts show on window bells and Today&apos;s Focus.</p>
            <div className="rounded-2xl bg-white border border-black/[0.05] px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[14px] font-semibold">Show alerts</p>
                <p className="text-[12px] text-[#8e8e93]">Overdue counts stay quiet when this is off.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={look.notifications}
                aria-label="Show alerts"
                onClick={() => setLook({ notifications: !look.notifications })}
                className={`relative w-12 h-7 rounded-full ${look.notifications ? "bg-[#1f6b45]" : "bg-[#d8d8dc]"}`}
              >
                <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white transition-transform ${look.notifications ? "translate-x-5" : ""}`} />
              </button>
            </div>
          </div>
        )}
        {section === "account" && (
          <form onSubmit={saveName} className="max-w-md space-y-3">
            <h2 className="text-[22px] font-semibold">Account</h2>
            <p className="text-[12px] text-[#8e8e93]">This name is the one on the desktop greeting.</p>
            <label className="block text-[12px] text-[#8e8e93]">
              Name
              <input
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                className="mt-1 w-full h-9 px-3 rounded-lg bg-white border border-black/[0.06] text-[13px] text-[#1c1c1e] outline-none"
              />
            </label>
            <div className="flex items-center gap-3">
              <button type="submit" className={greenBtn}>Save</button>
              {note && <span className="text-[12px] text-[#1f6b45]">{note}</span>}
            </div>
            <div className="rounded-2xl bg-white border border-black/[0.05] px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[14px] font-semibold">PC desktop</p>
                <p className="text-[12px] text-[#8e8e93]">Turn this off to return to the classic Dayflow layout.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked
                aria-label="Switch to PC UI"
                onClick={() => setEnabled(false)}
                className="relative w-12 h-7 rounded-full bg-[#1f6b45]"
              >
                <span className="absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white translate-x-5" />
              </button>
            </div>
            {isSuperAdmin ? (
              <div className="rounded-2xl bg-white border border-black/[0.05] px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[14px] font-semibold">Learn Project</p>
                  <p className="text-[12px] text-[#8e8e93]">Index screens and tables so Niva can answer where things live.</p>
                </div>
                <button
                  type="button"
                  disabled={learningProject}
                  onClick={async () => {
                    setLearningProject(true);
                    setNote("");
                    try {
                      const res = await fetch("/api/niva/learn-project", {
                        method: "POST",
                        credentials: "include",
                        headers: { "Content-Type": "application/json" },
                        body: "{}",
                      });
                      const data = await res.json();
                      setNote(data.success ? "Niva learned the project" : (data.error || "Learn Project failed"));
                    } catch {
                      setNote("Learn Project failed");
                    } finally {
                      setLearningProject(false);
                    }
                  }}
                  className="h-8 px-3 rounded-lg bg-[#1f6b45] text-white text-[12px] font-semibold disabled:opacity-60"
                >
                  {learningProject ? "Learning…" : "Learn"}
                </button>
              </div>
            ) : null}
            <button type="button" onClick={onLogout} className="h-9 px-3 rounded-lg border border-[#f0c9c6] text-[#b4233a] text-[13px] font-semibold">
              Log out
            </button>
          </form>
        )}
        {section === "privacy" && (
          <div className="max-w-md">
            <h2 className="text-[22px] font-semibold">Privacy</h2>
            <p className="text-[12px] text-[#8e8e93] mt-1 mb-4">Choose whether your name appears on the desktop.</p>
            <div className="rounded-2xl bg-white border border-black/[0.05] px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[14px] font-semibold">Show my name</p>
                <p className="text-[12px] text-[#8e8e93]">Greeting and account menu.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={look.showName}
                aria-label="Show my name"
                onClick={() => setLook({ showName: !look.showName })}
                className={`relative w-12 h-7 rounded-full ${look.showName ? "bg-[#1f6b45]" : "bg-[#d8d8dc]"}`}
              >
                <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white transition-transform ${look.showName ? "translate-x-5" : ""}`} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
