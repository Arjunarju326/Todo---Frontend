/** Shared Niva contracts used by the classic assistant and the PC window. */

export const CHAT_REQUEST_TIMEOUT_MS = 75_000;

export type NivaSource = { title?: string; url?: string };
export type NivaAction = { type?: string; label?: string; target_id?: number };
export type ChatDraftTask = {
  title?: string;
  description?: string;
  category?: string;
  priority?: string;
  dueDate?: string | null;
};

export type NivaPlanData = {
  summary?: string;
  time_blocks?: Array<{ start?: string; end?: string; type?: string; title?: string }>;
  learning_target?: { topic?: string; duration_minutes?: number };
};

export type NivaLearningData = {
  skill?: string;
  roadmap?: string[];
  completed?: string[];
};

export type NivaDoubtData = {
  offer_save?: boolean;
  practice_question?: string;
  used_search?: boolean;
  learning_payload?: Record<string, unknown>;
};

export type NivaWeeklyData = {
  tasksCompleted?: number;
  tasksOpen?: number;
  suggestion?: string;
  spending?: { expense_total?: number; currency?: string };
};

export type NivaBriefing = {
  greeting?: string;
  taskNudge?: string;
  methodTip?: string;
  newsBite?: string;
  responsibilityFocus?: string;
  profile?: { user_name?: string; role?: string; location?: string };
  stats?: { openCount?: number; overdueCount?: number; dueTodayCount?: number };
};

export type NivaMemory = {
  id: number;
  title: string;
  content: string;
  category?: string;
  tags?: string[];
};

export type ParsedAssistantReply = {
  content: string;
  suggestedTask: ChatDraftTask | null;
  tasksCreated: string[];
  memoriesSaved: string[];
  offerQuickActions: boolean;
  userMessage: string;
  intent: string;
  feedback: 1 | -1 | null;
  responseType: string;
  sources: NivaSource[];
  actions: NivaAction[];
  planData: NivaPlanData | null;
  learningData: NivaLearningData | null;
  doubtData: NivaDoubtData | null;
  weeklyData: NivaWeeklyData | null;
  /** Backend wrote tasks, memories, or other workspace records. */
  mutated: boolean;
};

export function isAbortError(err: unknown) {
  return (
    (err instanceof DOMException && err.name === "AbortError") ||
    (typeof err === "object" &&
      err !== null &&
      "name" in err &&
      (err as { name?: string }).name === "AbortError")
  );
}

function titlesFrom(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) =>
      item && typeof item === "object" && "title" in item && typeof (item as { title?: unknown }).title === "string"
        ? (item as { title: string }).title
        : ""
    )
    .filter(Boolean);
}

export function parseAssistantReply(
  data: Record<string, unknown>,
  userMessage: string
): ParsedAssistantReply {
  const tasksCreated = titlesFrom(data.tasks);
  const memoriesSaved = titlesFrom(data.memoriesSaved);
  const responseType = String(data.response_type || data.responseType || "text");
  const sources = (Array.isArray(data.sources) ? data.sources : []) as NivaSource[];
  const actions = (Array.isArray(data.actions) ? data.actions : []) as NivaAction[];
  const planData =
    responseType === "daily_plan" && data.data && typeof data.data === "object"
      ? (data.data as NivaPlanData)
      : null;
  const learningData =
    (responseType === "learning_plan" || responseType === "learning_progress") &&
    data.data &&
    typeof data.data === "object"
      ? (data.data as NivaLearningData)
      : null;
  const doubtData =
    responseType === "doubt_answer" && data.data && typeof data.data === "object"
      ? (data.data as NivaDoubtData)
      : null;
  const weeklyData =
    responseType === "weekly_review" && data.data && typeof data.data === "object"
      ? (data.data as NivaWeeklyData)
      : null;
  const suggestedTask =
    data.tasksCreated
      ? null
      : data.suggestedTask && typeof data.suggestedTask === "object"
        ? (data.suggestedTask as ChatDraftTask)
        : null;
  const mutated = Boolean(
    data.tasksCreated ||
      memoriesSaved.length ||
      tasksCreated.length ||
      responseType === "finance_confirmation" ||
      responseType === "memory_confirmation"
  );
  return {
    content:
      (typeof data.reply === "string" && data.reply) ||
      (typeof data.response === "string" && data.response) ||
      "Okay.",
    suggestedTask,
    tasksCreated,
    memoriesSaved,
    offerQuickActions: Boolean(data.offerQuickActions) && !data.tasksCreated,
    userMessage,
    intent: typeof data.intent === "string" ? data.intent : "",
    feedback: null,
    responseType,
    sources,
    actions,
    planData,
    learningData,
    doubtData,
    weeklyData,
    mutated,
  };
}

export async function readAssistantJson(res: Response) {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    throw new Error("bad_json");
  }
}

export async function postFeedback(body: {
  rating: 1 | -1;
  message: string;
  reply: string;
  correction?: string;
  intent?: string;
}) {
  await fetch("/api/niva/feedback", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function fetchBriefing() {
  const res = await fetch("/api/assistant/briefing", { credentials: "include" });
  const data = await readAssistantJson(res);
  if (!data.success || !data.briefing || typeof data.briefing !== "object") return null;
  return data.briefing as NivaBriefing;
}

export async function fetchDayPlan() {
  const res = await fetch("/api/niva/day/today", { credentials: "include" });
  const data = await readAssistantJson(res);
  if (!data.plan || typeof data.plan !== "object") return null;
  return data.plan as NivaPlanData;
}

export async function fetchMemories() {
  const res = await fetch("/api/niva/memories", { credentials: "include" });
  const data = await readAssistantJson(res);
  if (!data.success || !Array.isArray(data.memories)) return [];
  return data.memories as NivaMemory[];
}

export async function patchMemory(id: number, title: string, content: string) {
  const res = await fetch("/api/niva/memories", {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, title, content }),
  });
  const data = await readAssistantJson(res);
  if (!data.success || !data.memory || typeof data.memory !== "object") return null;
  return data.memory as NivaMemory;
}

export async function archiveMemory(id: number) {
  const res = await fetch(`/api/niva/memories?id=${id}`, {
    method: "DELETE",
    credentials: "include",
  });
  const data = await readAssistantJson(res);
  return Boolean(data.success);
}
