"use client";

import { useCallback, useEffect, useState } from "react";
import {
  normalizeTask,
  type BillItem,
  type DebtItem,
  type DeskStats,
  type GoalItem,
  type HabitItem,
  type JobItem,
  type CalendarEventItem,
  type NoteItem,
  type ProjectItem,
  type SettingsItem,
  type TaskItem,
  type TxItem,
} from "./pcShared";

async function readJson(res: Response) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export function useWorkspace() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [transactions, setTransactions] = useState<TxItem[]>([]);
  const [debts, setDebts] = useState<DebtItem[]>([]);
  const [bills, setBills] = useState<BillItem[]>([]);
  const [habits, setHabits] = useState<HabitItem[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [settings, setSettings] = useState<SettingsItem>({
    userName: "Arjun",
    currency: "₹",
  });
  const [stats, setStats] = useState<DeskStats>({});
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const [dashRes, taskRes, projectRes, eventRes, finRes, habitRes, noteRes, growthRes] =
        await Promise.all([
          fetch("/api/dashboard", { credentials: "include" }),
          fetch("/api/tasks", { credentials: "include" }),
          fetch("/api/projects", { credentials: "include" }),
          fetch("/api/events", { credentials: "include" }),
          fetch("/api/finance", { credentials: "include" }),
          fetch("/api/habits", { credentials: "include" }),
          fetch("/api/notes", { credentials: "include" }),
          fetch("/api/growth", { credentials: "include" }),
        ]);
      const dash = await readJson(dashRes);
      const taskData = await readJson(taskRes);
      const projectData = await readJson(projectRes);
      const eventData = await readJson(eventRes);
      const fin = await readJson(finRes);
      const habitData = await readJson(habitRes);
      const noteData = await readJson(noteRes);
      const growth = await readJson(growthRes);
      if (dash?.success) {
        setStats(dash.stats || {});
        setSettings(dash.settings || {});
        if (!growth?.success) setGoals(dash.learningGoals || []);
      }
      if (taskData?.success) {
        setTasks(
          (taskData.tasks || []).map((task: Record<string, unknown>) =>
            normalizeTask(task)
          )
        );
      }
      if (projectData?.success) {
        setProjects(
          (projectData.projects || []).map((project: Record<string, unknown>) => ({
            _id: String(project._id || project.id || ""),
            name: String(project.name || ""),
            description: typeof project.description === "string" ? project.description : "",
            category: String(project.category || "WORK"),
            deadline: typeof project.deadline === "string" ? project.deadline : null,
          }))
        );
      }
      if (eventData?.success) {
        setEvents(
          (eventData.events || []).map((event: Record<string, unknown>) => ({
            _id: String(event._id || event.id || ""),
            title: String(event.title || ""),
            description: typeof event.description === "string" ? event.description : "",
            startsAt: String(event.startsAt || event.starts_at || ""),
            endsAt: typeof event.endsAt === "string" ? event.endsAt : typeof event.ends_at === "string" ? event.ends_at : null,
            category: String(event.category || "PERSONAL"),
            projectId: event.projectId ? String(event.projectId) : null,
            sourceTaskId: event.sourceTaskId ? String(event.sourceTaskId) : null,
          }))
        );
      }
      if (fin?.success) {
        setTransactions(fin.transactions || []);
        setDebts(fin.debts || []);
        setBills(fin.bills || []);
      }
      if (habitData?.success) setHabits(habitData.habits || []);
      if (noteData?.success) setNotes(noteData.notes || []);
      if (growth?.success) {
        setGoals(growth.learningGoals || []);
        setJobs(growth.jobApplications || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const toggleTask = useCallback(
    async (task: TaskItem) => {
      const next = task.status === "DONE" ? "TODO" : "DONE";
      setTasks((prev) =>
        prev.map((t) => (t._id === task._id ? { ...t, status: next } : t))
      );
      await fetch("/api/tasks", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: task._id, status: next }),
      });
      reload();
    },
    [reload]
  );

  const createTask = useCallback(
    async (body: Record<string, unknown>) => {
      const res = await fetch("/api/tasks", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await readJson(res);
      if (!data?.success) return null;
      await reload();
      const task = data.task;
      if (!task || typeof task !== "object") return null;
      const id = String(task._id || task.id || "");
      return id || null;
    },
    [reload]
  );

  const deleteTask = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/tasks?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await readJson(res);
      if (data?.success) await reload();
      return Boolean(data?.success);
    },
    [reload]
  );

  const deleteNote = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/notes?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await readJson(res);
      if (data?.success) await reload();
      return Boolean(data?.success);
    },
    [reload]
  );

  const updateTask = useCallback(
    async (id: string, body: Record<string, unknown>) => {
      const res = await fetch("/api/tasks", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...body }),
      });
      const data = await readJson(res);
      if (data?.success) await reload();
      return Boolean(data?.success);
    },
    [reload]
  );

  const createNote = useCallback(
    async (title: string, content: string) => {
      const res = await fetch("/api/notes", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content, category: "GENERAL" }),
      });
      const data = await readJson(res);
      if (data?.success) await reload();
      return Boolean(data?.success);
    },
    [reload]
  );

  const toggleHabit = useCallback(
    async (habit: HabitItem, dateStr: string) => {
      await fetch("/api/habits", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: habit._id, dateStr }),
      });
      reload();
    },
    [reload]
  );

  const createHabit = useCallback(
    async (name: string) => {
      const res = await fetch("/api/habits", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, category: "ROUTINE", targetDaysPerWeek: 7 }),
      });
      const data = await readJson(res);
      if (data?.success) await reload();
      return Boolean(data?.success);
    },
    [reload]
  );

  const createTx = useCallback(
    async (body: Record<string, unknown>) => {
      const res = await fetch("/api/finance", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await readJson(res);
      if (data?.success) await reload();
      return Boolean(data?.success);
    },
    [reload]
  );

  const saveSettings = useCallback(
    async (next: SettingsItem) => {
      const res = await fetch("/api/settings", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      const data = await readJson(res);
      if (data?.success && data.settings) setSettings(data.settings);
      return Boolean(data?.success);
    },
    []
  );

  const createProject = useCallback(async (body: Record<string, unknown>) => {
    const res = await fetch("/api/projects", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await readJson(res);
    if (!data?.success) return null;
    await reload();
    const project = data.project;
    return project && typeof project === "object" ? String(project._id || project.id || "") || null : null;
  }, [reload]);

  const updateProject = useCallback(async (id: string, body: Record<string, unknown>) => {
    const res = await fetch("/api/projects", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...body }),
    });
    const data = await readJson(res);
    if (data?.success) await reload();
    return Boolean(data?.success);
  }, [reload]);

  const createEvent = useCallback(async (body: Record<string, unknown>) => {
    const res = await fetch("/api/events", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await readJson(res);
    if (!data?.success) return null;
    await reload();
    const event = data.event;
    return event && typeof event === "object" ? String(event._id || event.id || "") || null : null;
  }, [reload]);

  const updateEvent = useCallback(async (id: string, body: Record<string, unknown>) => {
    const res = await fetch("/api/events", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...body }),
    });
    const data = await readJson(res);
    if (data?.success) await reload();
    return Boolean(data?.success);
  }, [reload]);

  return {
    tasks,
    projects,
    events,
    transactions,
    debts,
    bills,
    habits,
    notes,
    goals,
    jobs,
    settings,
    stats,
    loading,
    reload,
    toggleTask,
    createTask,
    updateTask,
    deleteTask,
    deleteNote,
    createProject,
    updateProject,
    createEvent,
    updateEvent,
    createNote,
    toggleHabit,
    createHabit,
    createTx,
    saveSettings,
  };
}

export type Workspace = ReturnType<typeof useWorkspace>;
