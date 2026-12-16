"use client";

import React from "react";
import type { AppId } from "./pcShared";

function Glyph({ id }: { id: AppId }) {
  const common = {
    viewBox: "0 0 24 24",
    width: "62%",
    height: "62%",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  if (id === "tasks") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="8" />
        <path d="M8.5 12.2 11 14.6 15.8 9.4" />
      </svg>
    );
  }
  if (id === "projects") {
    return (
      <svg {...common}>
        <path d="M4 8.5 12 4.5 20 8.5 12 12.5 4 8.5Z" />
        <path d="M8 10.5 4 12.5 12 16.5 20 12.5 16 10.5" />
        <path d="M8 14.5 4 16.5 12 20.5 20 16.5 16 14.5" />
      </svg>
    );
  }
  if (id === "calendar") {
    return (
      <svg viewBox="0 0 24 24" width="68%" height="68%">
        <rect x="3.5" y="5" width="17" height="15" rx="2.2" fill="white" />
        <path d="M3.5 9.2h17" stroke="#e15b64" strokeWidth="3" />
        <rect x="3.5" y="5" width="17" height="4.4" rx="2.2" fill="#e15b64" />
        <path d="M8 3.5v3M16 3.5v3" stroke="#e15b64" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="8.2" cy="13" r="0.8" fill="#1f6b45" />
        <circle cx="12" cy="13" r="0.8" fill="#1f6b45" />
        <circle cx="15.8" cy="13" r="0.8" fill="#1f6b45" />
        <circle cx="8.2" cy="16.4" r="0.8" fill="#c5d0c8" />
        <circle cx="12" cy="16.4" r="0.8" fill="#c5d0c8" />
      </svg>
    );
  }
  if (id === "money") {
    return (
      <svg {...common}>
        <path d="M5 17V11" />
        <path d="M10 17V7" />
        <path d="M15 17v-5" />
        <path d="M19 17V9" />
      </svg>
    );
  }
  if (id === "notes") {
    return (
      <svg viewBox="0 0 24 24" width="66%" height="66%">
        <path
          d="M7 3.5h8.2L19 7.2V20a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 6 20V5A1.5 1.5 0 0 1 7.5 3.5Z"
          fill="#fff8df"
          stroke="#e2c56a"
        />
        <path d="M15 3.6V7.2H19" stroke="#e2c56a" fill="none" />
        <path d="M9 11h6M9 14h6M9 17h3.5" stroke="#c4a24a" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === "habits") {
    return (
      <svg {...common}>
        <path d="M12 20V10" />
        <path d="M12 14c-3-1-5-3.2-5-6 2.4.2 4.2 1.6 5 3.2" />
        <path d="M12 12.5c2.6-1 4.6-2.6 5-5.5-2.2.4-3.8 1.8-5 3.6" />
      </svg>
    );
  }
  if (id === "growth") {
    return (
      <svg {...common}>
        <path d="M4 16.5 9 11l3.2 3.2L20 6.5" />
        <path d="M14.5 6.5H20V12" />
      </svg>
    );
  }
  if (id === "niva") {
    return (
      <svg viewBox="0 0 24 24" width="70%" height="70%" fill="none">
        <path
          d="M4 14c2.2-4 4-6 6.2-6 1.6 0 2.2 2.2 3.6 2.2 2.2 0 3.4-4.2 6.2-4.2"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M4 18c2.4-2.2 4-2.6 6-.4 1.6 1.8 2.6 1.2 4-.6 1.6-2 3.2-2.2 6-1"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (id === "maps") {
    return (
      <svg viewBox="0 0 24 24" width="70%" height="70%" fill="none">
        <path d="M3.5 6.2 9 4l6 2.2L20.5 4v13.8L15 20l-6-2.2-5.5 2.2V6.2Z" fill="#d9efe3" stroke="#1f6b45" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M9 4v13.8M15 6.2V20" stroke="#1f6b45" strokeWidth="1.3" />
        <path d="M12 13.4c1.9-2.1 2.8-3.5 2.8-5A2.8 2.8 0 1 0 9.2 8.4c0 1.5.9 2.9 2.8 5Z" fill="#e15b64" stroke="#ffffff" strokeWidth="1" />
        <circle cx="12" cy="8.3" r="1" fill="#ffffff" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18" />
    </svg>
  );
}

const TILE: Record<AppId, string> = {
  tasks: "bg-gradient-to-b from-[#4eaf72] to-[#1d6a40] text-white",
  projects: "bg-gradient-to-b from-[#3f9a64] to-[#1a5c38] text-white",
  calendar: "bg-white text-[#1c1c1e]",
  money: "bg-gradient-to-b from-[#3d9a62] to-[#1e6b42] text-white",
  notes: "bg-gradient-to-b from-[#ffe9a8] to-[#f3d56a] text-[#8a6a12]",
  habits: "bg-gradient-to-b from-[#6fbf78] to-[#2f8a4a] text-white",
  growth: "bg-gradient-to-b from-[#b7a4e6] to-[#7d62c4] text-white",
  niva: "bg-gradient-to-b from-[#1f8f86] to-[#146e62] text-white",
  maps: "bg-gradient-to-b from-[#e9f5ee] to-[#cbe4d5] text-[#1f6b45]",
  settings: "bg-gradient-to-b from-[#e8e8ea] to-[#c8c8cc] text-[#3a3a3c]",
};

export function AppTile({
  id,
  size = 52,
  dock = false,
}: {
  id: AppId;
  size?: number;
  dock?: boolean;
}) {
  const radius = dock ? Math.round(size * 0.24) : Math.round(size * 0.22);
  if (id === "niva") {
    return (
      <span
        className="inline-flex overflow-hidden shadow-[0_6px_14px_rgba(0,0,0,0.18)] bg-[#e7f6ee]"
        style={{ width: size, height: size, borderRadius: radius }}
        aria-hidden
      >
        <img
          src="/images/assistant/smrti-winking.webp?v5"
          alt=""
          className="w-full h-full object-cover"
        />
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center justify-center shadow-[0_8px_16px_rgba(0,0,0,0.18)] ${TILE[id]}`}
      style={{ width: size, height: size, borderRadius: radius }}
      aria-hidden
    >
      <Glyph id={id} />
    </span>
  );
}
