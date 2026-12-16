export type DeskFocus =
  | { token: number; kind: "task"; taskId: string }
  | { token: number; kind: "new-task"; title: string }
  | { token: number; kind: "project"; key: string }
  | { token: number; kind: "new-project" }
  | { token: number; kind: "note"; noteId: string }
  | { token: number; kind: "new-note"; title: string }
  | { token: number; kind: "new-event"; title: string }
  | { token: number; kind: "new-tx"; title: string }
  | { token: number; kind: "niva"; question: string }
  | { token: number; kind: "calendar-task"; taskId: string }
  | { token: number; kind: "calendar-event"; eventId: string }
  | { token: number; kind: "bill"; billId: string }
  | { token: number; kind: "maps"; place?: string };

export type AppId =
  | "tasks"
  | "projects"
  | "calendar"
  | "money"
  | "notes"
  | "habits"
  | "growth"
  | "niva"
  | "maps"
  | "settings";

export type TaskItem = {
  _id: string;
  title: string;
  description?: string;
  category: string;
  priority: string;
  status: string;
  dueDate?: string | null;
  tags?: string[];
  isImportant?: boolean;
  createdAt?: string;
  updatedAt?: string;
  completedAt?: string;
  projectId?: string | null;
  projectName?: string | null;
  isMilestone?: boolean;
};

export type ProjectItem = {
  _id: string;
  name: string;
  description?: string;
  category: string;
  deadline?: string | null;
};

export type CalendarEventItem = {
  _id: string;
  title: string;
  description?: string;
  startsAt: string;
  endsAt?: string | null;
  category: string;
  projectId?: string | null;
  sourceTaskId?: string | null;
};

export type TxItem = {
  _id: string;
  title: string;
  type: string;
  amount: number;
  category: string;
  date: string;
};

export type DebtItem = {
  _id: string;
  personName?: string;
  type: string;
  totalAmount: number;
  paidAmount: number;
  status: string;
};

export type BillItem = {
  _id: string;
  title: string;
  amount: number;
  daysLeft?: number;
  reminderStatus?: string;
  expiresOn?: string;
  category?: string;
};

export type HabitItem = {
  _id: string;
  name: string;
  streak: number;
  completedDates?: string[];
  category?: string;
};

export type NoteItem = {
  _id: string;
  title: string;
  content?: string;
  isPinned?: boolean;
  category?: string;
};

export type GoalItem = {
  _id: string;
  title: string;
  progressPercentage?: number;
  status?: string;
  loggedHours?: number;
  weeklyTargetHours?: number;
  platformOrCourse?: string;
};

export type JobItem = {
  _id: string;
  company: string;
  role: string;
  status: string;
  location?: string;
};

export type SettingsItem = {
  userName?: string;
  currency?: string;
  monthlyIncome?: number;
  monthlyEmiCommitment?: number;
  savingsTarget?: number;
  timezone?: string;
};

export type DeskStats = {
  dueTodayCount?: number;
  overdueCount?: number;
  upcomingCount?: number;
  netBalance?: number;
  totalIncome?: number;
  totalExpense?: number;
  openCount?: number;
  completedCount?: number;
};

export const APP_LABEL: Record<AppId, string> = {
  tasks: "Tasks",
  projects: "Projects",
  calendar: "Calendar",
  money: "Money",
  notes: "Notes",
  habits: "Habits",
  growth: "Growth",
  niva: "Niva",
  maps: "Maps",
  settings: "Settings",
};

export const DESKTOP_APPS: AppId[] = [
  "tasks",
  "projects",
  "calendar",
  "money",
  "notes",
  "habits",
  "growth",
  "maps",
  "niva",
];

export const DOCK_APPS: AppId[] = [
  "niva",
  "tasks",
  "projects",
  "calendar",
  "money",
  "notes",
  "habits",
  "growth",
  "maps",
  "settings",
];

export const CATEGORY_META: Record<
  string,
  { label: string; color: string; soft: string }
> = {
  WORK: { label: "Work", color: "#2f8a52", soft: "#e5f6eb" },
  PERSONAL: { label: "Personal", color: "#7b61b5", soft: "#f1eafb" },
  LEARNING: { label: "Learning", color: "#3d8f68", soft: "#e7f4ec" },
  FINANCE: { label: "Finance", color: "#d36b86", soft: "#fdecef" },
};

export function categoryMeta(cat?: string) {
  return (
    CATEGORY_META[(cat || "PERSONAL").toUpperCase()] || {
      label: cat || "Personal",
      color: "#6b756f",
      soft: "#eef2ee",
    }
  );
}

export function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function sameDay(a: Date, b: Date) {
  return startOfDay(a).getTime() === startOfDay(b).getTime();
}

export function parseDate(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function parseDay(iso?: string | null) {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return parseDate(iso);
}

export function isoDay(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function toLocalIso(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
}

export function money(currency: string, n: number) {
  const sign = n < 0 ? "-" : "";
  return `${sign}${currency}${Math.abs(n).toLocaleString("en-IN")}`;
}

export function greetingFor(d: Date) {
  const h = d.getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export function isMilestone(task: TaskItem) {
  return Boolean(task.isMilestone) || (task.tags || []).some((tag) => tag.trim().toLowerCase() === "milestone");
}

export function noteLinkTag(noteId: string) {
  return `note:${noteId}`;
}

export function isProjectTag(tag: string) {
  const name = tag.trim().toLowerCase();
  return Boolean(name) && name !== "milestone" && name !== "event" && name !== "niva" && !name.startsWith("note:") && !name.startsWith("project:");
}

export function isCalendarEvent(task: TaskItem) {
  return (task.tags || []).some((tag) => tag.trim().toLowerCase() === "event");
}

export function projectName(task: TaskItem) {
  if (task.projectName) return task.projectName;
  const explicit = (task.tags || []).find((tag) => tag.trim().toLowerCase().startsWith("project:"));
  if (explicit) return explicit.split(":").slice(1).join(":").trim();
  const tag = (task.tags || []).find((item) => isProjectTag(item));
  if (tag) return tag.trim();
  return categoryMeta(task.category).label;
}

export function projectKey(task: TaskItem) {
  if (task.projectId) return `id:${task.projectId}`;
  const title = projectName(task);
  const tagged = (task.tags || []).some((tag) => isProjectTag(tag) || tag.trim().toLowerCase().startsWith("project:"));
  return tagged ? `tag:${title}` : "";
}

export function taskLinkedToNote(tasks: TaskItem[], noteId: string) {
  const tag = noteLinkTag(noteId);
  return tasks.find((task) => (task.tags || []).some((item) => item.trim() === tag)) || null;
}

export function normalizeTask(raw: Record<string, unknown>): TaskItem {
  const due = raw.dueDate ?? raw.due_date;
  return {
    _id: String(raw._id || raw.id || ""),
    title: String(raw.title || ""),
    description: typeof raw.description === "string" ? raw.description : "",
    category: String(raw.category || "PERSONAL"),
    priority: String(raw.priority || "MEDIUM"),
    status: String(raw.status || "TODO"),
    dueDate: typeof due === "string" ? due : null,
    tags: Array.isArray(raw.tags) ? raw.tags.map((tag) => String(tag)) : [],
    isImportant: Boolean(raw.isImportant ?? raw.is_important),
    projectId: raw.projectId ? String(raw.projectId) : null,
    projectName: typeof raw.projectName === "string" && raw.projectName ? raw.projectName : null,
    isMilestone: Boolean(raw.isMilestone ?? raw.is_milestone),
    createdAt: stringField(raw.createdAt ?? raw.created_at),
    updatedAt: stringField(raw.updatedAt ?? raw.updated_at),
    completedAt: stringField(raw.completedAt ?? raw.completed_at),
  };
}

function stringField(value: unknown) {
  return typeof value === "string" && value ? value : undefined;
}

export function bucketExpense(category: string) {
  const c = (category || "").toUpperCase();
  if (["FOOD", "BILLS", "EMI", "RENT", "GROCERIES"].includes(c)) return "Essentials";
  if (["TRAVEL", "SHOPPING", "ENTERTAINMENT"].includes(c)) return "Lifestyle";
  return "Other";
}

export function monthMatrix(year: number, month: number) {
  const first = new Date(year, month, 1).getDay();
  const count = new Date(year, month + 1, 0).getDate();
  const cells: Array<number | null> = [
    ...Array.from({ length: first }, () => null),
    ...Array.from({ length: count }, (_, i) => i + 1),
  ];
  while (cells.length < 42) cells.push(null);
  return cells;
}
