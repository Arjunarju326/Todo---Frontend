export type SmrtiPose =
  | "default"
  | "greeting"
  | "winking"
  | "thinking"
  | "explaining"
  | "pointing"
  | "success"
  | "listening"
  | "working"
  | "notifying"
  | "completed";

export const SMRTI_POSES: SmrtiPose[] = [
  "greeting",
  "winking",
  "thinking",
  "explaining",
  "pointing",
  "success",
  "listening",
  "working",
  "notifying",
  "completed",
];

const CACHE = "v5";

export const SMRTI_AVATARS: Record<SmrtiPose, string> = {
  default: `/images/assistant/smrti-winking.webp?${CACHE}`,
  greeting: `/images/assistant/smrti-greeting.webp?${CACHE}`,
  winking: `/images/assistant/smrti-winking.webp?${CACHE}`,
  thinking: `/images/assistant/smrti-thinking.webp?${CACHE}`,
  explaining: `/images/assistant/smrti-explaining.webp?${CACHE}`,
  pointing: `/images/assistant/smrti-pointing.webp?${CACHE}`,
  success: `/images/assistant/smrti-success.webp?${CACHE}`,
  listening: `/images/assistant/smrti-listening.webp?${CACHE}`,
  working: `/images/assistant/smrti-working.webp?${CACHE}`,
  notifying: `/images/assistant/smrti-notifying.webp?${CACHE}`,
  completed: `/images/assistant/smrti-completed.webp?${CACHE}`,
};

/** Warm browser cache for common poses so swaps feel instant. */
export function preloadSmrtiAvatars(poses: SmrtiPose[] = ["winking", "greeting", "thinking", "listening", "completed"]) {
  if (typeof window === "undefined") return;
  for (const pose of poses) {
    const src = SMRTI_AVATARS[pose];
    if (!src) continue;
    const img = new Image();
    img.decoding = "async";
    img.src = src;
  }
}

export function smrtiPoseFromMood(mood?: string): SmrtiPose {
  switch ((mood || "").toLowerCase()) {
    case "welcome":
      return "winking";
    case "focus":
      return "pointing";
    case "celebrate":
      return "success";
    case "encourage":
      return "greeting";
    case "notify":
    case "alert":
      return "notifying";
    case "done":
    case "complete":
      return "completed";
    case "work":
      return "working";
    default:
      return "winking";
  }
}
