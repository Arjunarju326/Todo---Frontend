import { APP_LABEL, DESKTOP_APPS, type AppId } from "./pcShared";

export const LAUNCH_APPS: AppId[] = [...DESKTOP_APPS, "settings"];

export type DesktopAction =
  | "search"
  | "guide"
  | "cycle-next"
  | "cycle-prev"
  | "minimize"
  | "restore"
  | "close"
  | "zoom"
  | "move-left"
  | "move-right"
  | "move-up"
  | "move-down"
  | "resize-left"
  | "resize-right"
  | "resize-up"
  | "resize-down"
  | { launch: AppId };

export const SHORTCUT_GUIDE: Array<{ keys: string; label: string }> = [
  { keys: "Ctrl Alt K", label: "Search" },
  { keys: "Ctrl Alt 1–9", label: "Open an app from the Dock order, ending with Settings" },
  { keys: "Ctrl Alt ]", label: "Focus the next window" },
  { keys: "Ctrl Alt [", label: "Focus the previous window" },
  { keys: "Ctrl Alt M", label: "Minimize the front window" },
  { keys: "Ctrl Alt Shift M", label: "Restore the last minimized window" },
  { keys: "Ctrl Alt W", label: "Close the front window" },
  { keys: "Ctrl Alt Z", label: "Zoom the front window" },
  { keys: "Ctrl Alt arrows", label: "Move the front window" },
  { keys: "Ctrl Alt Shift arrows", label: "Resize the front window" },
  { keys: "Ctrl Alt /", label: "Open this shortcut guide" },
];

const BROWSER_KEYS = new Set(["r", "l", "p", "t", "w", "n", "f", "h", "j", "d", "tab"]);

export function browserShortcut(event: KeyboardEvent) {
  const key = event.key.toLowerCase();
  const ctrl = event.ctrlKey || event.metaKey;
  if (event.key === "F5") return true;
  if (event.altKey && !event.ctrlKey && !event.metaKey && (key === "d" || key === "left" || key === "right")) return true;
  if (ctrl && event.key === "Tab") return true;
  if (ctrl && !event.altKey && BROWSER_KEYS.has(key)) return true;
  if (ctrl && !event.altKey && /^[1-9]$/.test(event.key)) return true;
  return false;
}

export function matchDesktopAction(event: KeyboardEvent): DesktopAction | null {
  if (event.metaKey || browserShortcut(event)) return null;
  if (!event.ctrlKey || !event.altKey) return null;
  const key = event.key.toLowerCase();
  if (key === "k") return "search";
  if (key === "/" || key === "?") return "guide";
  if (key === "]" || key === "}") return event.shiftKey ? "cycle-prev" : "cycle-next";
  if (key === "[" || key === "{") return event.shiftKey ? "cycle-next" : "cycle-prev";
  if (key === "m") return event.shiftKey ? "restore" : "minimize";
  if (key === "w") return "close";
  if (key === "z") return "zoom";
  const digit = event.key === "0" ? 10 : Number(event.key);
  if (digit >= 1 && digit <= LAUNCH_APPS.length) return { launch: LAUNCH_APPS[digit - 1] };
  const move = event.shiftKey ? "resize" : "move";
  if (event.key === "ArrowLeft") return `${move}-left` as DesktopAction;
  if (event.key === "ArrowRight") return `${move}-right` as DesktopAction;
  if (event.key === "ArrowUp") return `${move}-up` as DesktopAction;
  if (event.key === "ArrowDown") return `${move}-down` as DesktopAction;
  return null;
}

export function launchHint(index: number) {
  return `Ctrl Alt ${index === 9 ? 0 : index + 1}`;
}

export function appLaunchLabel(id: AppId, index: number) {
  return `${APP_LABEL[id]}, ${launchHint(index)}`;
}
