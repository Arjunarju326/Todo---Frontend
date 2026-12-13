"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const STORAGE_KEY = "dayflow.pcDesktop";
const LOOK_KEY = "dayflow.pcLook";

export const WALLPAPERS = [
  { id: "alpine", name: "Alpine Lake", src: "/images/pc-alpine-lake.jpg" },
  { id: "forest", name: "Forest", src: "/images/hero-forest.jpg" },
  { id: "coast", name: "Coast", src: "/images/hero-coast.jpg" },
  { id: "aurora", name: "Aurora", src: "/images/hero-aurora.jpg" },
  { id: "meadow", name: "Meadow", src: "/images/hero-meadow.jpg" },
  { id: "dunes", name: "Dunes", src: "/images/hero-dunes.jpg" },
] as const;

export type PcLook = {
  appearance: "light" | "dark";
  wallpaper: string;
  dockSize: "compact" | "regular" | "large";
  notifications: boolean;
  showName: boolean;
};

export const DEFAULT_LOOK: PcLook = {
  appearance: "light",
  wallpaper: "alpine",
  dockSize: "regular",
  notifications: true,
  showName: true,
};

type PcDesktopValue = {
  enabled: boolean;
  ready: boolean;
  setEnabled: (on: boolean) => void;
  look: PcLook;
  setLook: (partial: Partial<PcLook>) => void;
};

const PcDesktopContext = createContext<PcDesktopValue | null>(null);

export function PcDesktopProvider({ children }: { children: React.ReactNode }) {
  const [enabled, setEnabledState] = useState(false);
  const [look, setLookState] = useState<PcLook>(DEFAULT_LOOK);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      setEnabledState(localStorage.getItem(STORAGE_KEY) === "1");
      const raw = localStorage.getItem(LOOK_KEY);
      if (raw) setLookState({ ...DEFAULT_LOOK, ...JSON.parse(raw) });
    } catch {
      /* ignore */
    }
    setReady(true);
  }, []);

  const setEnabled = useCallback((on: boolean) => {
    setEnabledState(on);
    try {
      localStorage.setItem(STORAGE_KEY, on ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, []);

  const setLook = useCallback((partial: Partial<PcLook>) => {
    setLookState((prev) => {
      const next = { ...prev, ...partial };
      try {
        localStorage.setItem(LOOK_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ enabled: ready ? enabled : false, ready, setEnabled, look, setLook }),
    [enabled, ready, setEnabled, look, setLook]
  );

  return (
    <PcDesktopContext.Provider value={value}>{children}</PcDesktopContext.Provider>
  );
}

export function usePcDesktop() {
  const ctx = useContext(PcDesktopContext);
  if (!ctx) {
    throw new Error("usePcDesktop must be used within PcDesktopProvider");
  }
  return ctx;
}
