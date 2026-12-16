"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Compass,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type { AppId, DeskFocus } from "./pcShared";
import type { Workspace } from "./useWorkspace";

type MapTypeId = "roadmap" | "satellite" | "hybrid" | "terrain";

type MapTab = {
  id: string;
  title: string;
  query: string;
  lat: number;
  lng: number;
  zoom: number;
  mapType: MapTypeId;
  address: string;
};

const PRESET_PLACES: Array<{
  title: string;
  address: string;
  lat: number;
  lng: number;
  zoom: number;
}> = [
  {
    title: "Kochi Marine Drive",
    address: "Marine Drive, Ernakulam, Kochi, Kerala",
    lat: 9.9781,
    lng: 76.2757,
    zoom: 14,
  },
  {
    title: "Bengaluru Indiranagar",
    address: "Indiranagar, Bengaluru, Karnataka",
    lat: 12.9784,
    lng: 77.6408,
    zoom: 14,
  },
  {
    title: "Zoho Estancia",
    address: "Estancia IT Park, Guduvancheri, Chennai",
    lat: 12.8315,
    lng: 80.0493,
    zoom: 15,
  },
  {
    title: "India Overview",
    address: "India",
    lat: 20.5937,
    lng: 78.9629,
    zoom: 5,
  },
];

type GoogleMapsApi = {
  maps: {
    Map: new (el: HTMLElement, opts: Record<string, unknown>) => {
      setCenter: (pos: { lat: number; lng: number }) => void;
      setZoom: (z: number) => void;
      getZoom: () => number | undefined;
      setMapTypeId: (id: string) => void;
      panTo: (pos: { lat: number; lng: number }) => void;
    };
    Geocoder: new () => {
      geocode: (
        req: { address: string },
        cb: (
          results: Array<{
            formatted_address?: string;
            geometry?: { location?: { lat: () => number; lng: () => number } };
          }> | null,
          status: string
        ) => void
      ) => void;
    };
    marker?: {
      AdvancedMarkerElement?: new (opts: Record<string, unknown>) => {
        position: { lat: number; lng: number } | null;
        title: string;
        map: unknown;
      };
    };
    Marker?: new (opts: Record<string, unknown>) => {
      setPosition: (pos: { lat: number; lng: number }) => void;
      setTitle: (t: string) => void;
      setMap: (map: unknown) => void;
    };
  };
};

declare global {
  interface Window {
    google?: GoogleMapsApi;
    gm_authFailure?: () => void;
    __dayflowMapsPromise?: Promise<GoogleMapsApi>;
  }
}

function loadGoogleMaps(apiKey: string): Promise<GoogleMapsApi> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Browser environment required"));
  }
  if (window.google?.maps?.Map) {
    return Promise.resolve(window.google);
  }
  if (window.__dayflowMapsPromise) {
    return window.__dayflowMapsPromise;
  }

  window.__dayflowMapsPromise = new Promise<GoogleMapsApi>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>("script[data-dayflow-gmaps]");
    if (existing) {
      existing.addEventListener("load", () => {
        if (window.google?.maps?.Map) resolve(window.google);
        else reject(new Error("Google Maps SDK loaded without google.maps.Map"));
      });
      existing.addEventListener("error", () => reject(new Error("Failed to load Google Maps script")));
      return;
    }

    const script = document.createElement("script");
    script.dataset.dayflowGmaps = "1";
    script.async = true;
    script.defer = true;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey
    )}&libraries=places,marker&v=weekly`;
    script.onload = () => {
      if (window.google?.maps?.Map) {
        resolve(window.google);
      } else {
        window.__dayflowMapsPromise = undefined;
        reject(new Error("Google Maps failed to initialize."));
      }
    };
    script.onerror = () => {
      window.__dayflowMapsPromise = undefined;
      reject(new Error("Could not reach Google Maps API."));
    };
    document.head.appendChild(script);
  });

  return window.__dayflowMapsPromise;
}

function makeTab(place = PRESET_PLACES[0], suffix = ""): MapTab {
  return {
    id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: suffix ? `${place.title} ${suffix}` : place.title,
    query: place.title,
    lat: place.lat,
    lng: place.lng,
    zoom: place.zoom,
    mapType: "roadmap",
    address: place.address,
  };
}

export function MapsApp({
  ws,
  query,
  focus,
  onOpenRecord,
  onNotice,
}: {
  ws: Workspace;
  query: string;
  focus?: DeskFocus | null;
  onOpenRecord?: (app: AppId, focus: DeskFocus, message: string) => void;
  onNotice?: (message: string, ok?: boolean) => void;
}) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";
  const mapId = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || "";

  const [tabs, setTabs] = useState<MapTab[]>(() => [
    makeTab(PRESET_PLACES[0]),
    makeTab(PRESET_PLACES[1]),
  ]);
  const [activeTabId, setActiveTabId] = useState<string>(() => "");
  const effectiveActiveId = tabs.some((t) => t.id === activeTabId)
    ? activeTabId
    : tabs[0]?.id || "";
  const activeTab = tabs.find((t) => t.id === effectiveActiveId) || tabs[0];

  const [searchText, setSearchText] = useState(activeTab?.query || "");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [sdkState, setSdkState] = useState<"loading" | "ready" | "error">(
    apiKey ? "loading" : "error"
  );
  const [sdkError, setSdkError] = useState(
    apiKey ? "" : "NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is not configured."
  );

  const canvasRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<InstanceType<GoogleMapsApi["maps"]["Map"]> | null>(null);
  const markerRef = useRef<{
    setMap?: (m: unknown) => void;
    map?: unknown;
  } | null>(null);

  useEffect(() => {
    if (!activeTabId && tabs[0]) setActiveTabId(tabs[0].id);
  }, [activeTabId, tabs]);

  useEffect(() => {
    if (activeTab) setSearchText(activeTab.query);
  }, [activeTab?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const patchActiveTab = useCallback(
    (partial: Partial<MapTab>) => {
      setTabs((prev) =>
        prev.map((tab) => (tab.id === effectiveActiveId ? { ...tab, ...partial } : tab))
      );
    },
    [effectiveActiveId]
  );

  const searchAddress = useCallback(
    async (address: string) => {
      const needle = address.trim();
      if (!needle) return;
      const g = window.google;
      if (!g?.maps?.Geocoder) {
        onNotice?.("Maps geocoder is unavailable right now", false);
        return;
      }
      const geocoder = new g.maps.Geocoder();
      geocoder.geocode({ address: needle }, (results, status) => {
        const hit = results?.[0];
        const loc = hit?.geometry?.location;
        if (status === "OK" && loc) {
          const lat = loc.lat();
          const lng = loc.lng();
          const formatted = hit.formatted_address || needle;
          const shortTitle = formatted.split(",")[0].trim() || needle;
          patchActiveTab({
            title: shortTitle,
            query: needle,
            address: formatted,
            lat,
            lng,
            zoom: 14,
          });
          setSearchText(needle);
        } else {
          onNotice?.(`Could not locate “${needle}” (${status})`, false);
        }
      });
    },
    [onNotice, patchActiveTab]
  );

  useEffect(() => {
    if (focus?.kind === "maps" && focus.place) {
      setSearchText(focus.place);
      void searchAddress(focus.place);
    }
  }, [focus, searchAddress]);

  useEffect(() => {
    if (!apiKey) return;
    let cancelled = false;
    const prevAuthFail = window.gm_authFailure;
    window.gm_authFailure = () => {
      if (cancelled) return;
      setSdkState("error");
      setSdkError(
        `Google Maps API rejected this origin (${window.location.origin}). Check HTTP referrer allowlist or key billing in Google Cloud Console.`
      );
      prevAuthFail?.();
    };

    loadGoogleMaps(apiKey)
      .then((g) => {
        if (cancelled || !canvasRef.current) return;
        const map = new g.maps.Map(canvasRef.current, {
          center: { lat: activeTab?.lat ?? 9.9781, lng: activeTab?.lng ?? 76.2757 },
          zoom: activeTab?.zoom ?? 14,
          mapId: mapId || undefined,
          mapTypeId: activeTab?.mapType || "roadmap",
          disableDefaultUI: true,
          gestureHandling: "greedy",
        });
        mapRef.current = map;
        setSdkState("ready");
        setSdkError("");
      })
      .catch((err) => {
        if (cancelled) return;
        setSdkState("error");
        setSdkError(err instanceof Error ? err.message : "Failed to load Google Maps");
      });

    return () => {
      cancelled = true;
      window.gm_authFailure = prevAuthFail;
    };
  }, [apiKey, mapId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map = mapRef.current;
    const g = window.google;
    if (!map || !g?.maps || !activeTab || sdkState !== "ready") return;
    const pos = { lat: activeTab.lat, lng: activeTab.lng };
    map.panTo(pos);
    map.setZoom(activeTab.zoom);
    map.setMapTypeId(activeTab.mapType);

    if (markerRef.current) {
      if ("map" in markerRef.current && markerRef.current.map !== undefined) {
        markerRef.current.map = null;
      } else {
        markerRef.current.setMap?.(null);
      }
      markerRef.current = null;
    }

    if (mapId && g.maps.marker?.AdvancedMarkerElement) {
      markerRef.current = new g.maps.marker.AdvancedMarkerElement({
        map,
        position: pos,
        title: activeTab.title,
      });
    } else if (g.maps.Marker) {
      markerRef.current = new g.maps.Marker({
        map,
        position: pos,
        title: activeTab.title,
      });
    }
  }, [activeTab, mapId, sdkState]);

  const addNewTab = () => {
    const next = makeTab(PRESET_PLACES[tabs.length % PRESET_PLACES.length]);
    setTabs((prev) => [...prev, next]);
    setActiveTabId(next.id);
  };

  const closeMapTab = (id: string) => {
    setTabs((prev) => {
      if (prev.length <= 1) return prev;
      const idx = prev.findIndex((t) => t.id === id);
      if (idx < 0) return prev;
      const next = prev.filter((t) => t.id !== id);
      if (effectiveActiveId === id) {
        const neighbour = next[idx] ?? next[idx - 1];
        if (neighbour) setActiveTabId(neighbour.id);
      }
      return next;
    });
  };

  const eventLocations = ws.events
    .filter((ev) => ev.description?.toLowerCase().includes("location:"))
    .map((ev) => ({
      id: ev._id,
      title: ev.title,
      location: ev.description!.replace(/.*location:\s*/i, "").trim(),
    }));

  const filteredPresets = PRESET_PLACES.filter((place) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return (
      place.title.toLowerCase().includes(needle) ||
      place.address.toLowerCase().includes(needle)
    );
  });

  return (
    <div className="h-full flex flex-col min-h-0">
      {/* macOS-style Window Tab Bar */}
      <div
        role="tablist"
        aria-label="Map tabs"
        className="pc-tabbar shrink-0 flex items-center px-2 gap-0.5 border-b border-black/[0.08]"
      >
        <div className="flex-1 min-w-0 flex items-center overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const active = tab.id === effectiveActiveId;
            return (
              <div
                key={tab.id}
                role="tab"
                aria-selected={active}
                tabIndex={0}
                onClick={() => setActiveTabId(tab.id)}
                onDoubleClick={() => {
                  setRenamingId(tab.id);
                  setRenameDraft(tab.title);
                }}
                onMouseDown={(e) => {
                  if (e.button === 1 && tabs.length > 1) {
                    e.preventDefault();
                    closeMapTab(tab.id);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActiveTabId(tab.id);
                  }
                }}
                className={`pc-tab group ${active ? "active" : ""}`}
              >
                <MapPin className="w-3 h-3 shrink-0 opacity-70" />
                {renamingId === tab.id ? (
                  <input
                    autoFocus
                    value={renameDraft}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={() => {
                      const clean = renameDraft.trim();
                      if (clean) {
                        setTabs((prev) =>
                          prev.map((t) => (t.id === tab.id ? { ...t, title: clean } : t))
                        );
                      }
                      setRenamingId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                      if (e.key === "Escape") setRenamingId(null);
                    }}
                    className="min-w-0 flex-1 bg-transparent text-[11px] font-medium outline-none border-b border-[#1f6b45]"
                  />
                ) : (
                  <span className="truncate text-[11.5px] font-medium flex-1">
                    {tab.title}
                  </span>
                )}
                {tabs.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Close ${tab.title} tab`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      closeMapTab(tab.id);
                    }}
                    className="pc-tab-close inline-flex items-center justify-center w-4 h-4 rounded hover:bg-black/10"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <button
          type="button"
          aria-label="New map tab"
          onClick={addNewTab}
          className="w-6 h-6 rounded-md inline-flex items-center justify-center text-[#6e6e73] hover:bg-black/[0.06] shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 min-h-0 flex">
        <aside className="w-[216px] shrink-0 border-r border-black/[0.06] bg-[#fbfbfa] p-3 flex flex-col overflow-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void searchAddress(searchText);
            }}
            className="mb-3"
          >
            <label className="relative block">
              <Search className="w-3.5 h-3.5 text-[#8e8e93] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search Maps"
                aria-label="Search place on Google Maps"
                className="w-full h-8 pl-8 pr-2 rounded-lg bg-white border border-black/[0.06] text-[12px] outline-none"
              />
            </label>
          </form>

          <p className="text-[11px] font-semibold text-[#8e8e93] px-1.5 mb-1">
            Favorites
          </p>
          <div className="space-y-1">
            {filteredPresets.map((place) => {
              const selected =
                Math.abs((activeTab?.lat || 0) - place.lat) < 0.002 &&
                Math.abs((activeTab?.lng || 0) - place.lng) < 0.002;
              return (
                <button
                  key={place.title}
                  type="button"
                  onClick={() => {
                    patchActiveTab({
                      title: place.title,
                      query: place.title,
                      address: place.address,
                      lat: place.lat,
                      lng: place.lng,
                      zoom: place.zoom,
                    });
                    setSearchText(place.title);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors ${
                    selected
                      ? "bg-[#1f6b45] text-white"
                      : "hover:bg-black/[0.04] text-[#1c1c1e]"
                  }`}
                >
                  <p className="text-[12.5px] font-semibold truncate">{place.title}</p>
                  <p
                    className={`text-[10.5px] truncate ${
                      selected ? "text-white/80" : "text-[#8e8e93]"
                    }`}
                  >
                    {place.address}
                  </p>
                </button>
              );
            })}
          </div>

          {eventLocations.length > 0 && (
            <>
              <p className="text-[11px] font-semibold text-[#8e8e93] px-1.5 mt-4 mb-1">
                Scheduled Places
              </p>
              <div className="space-y-1">
                {eventLocations.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void searchAddress(item.location)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-black/[0.04] text-[#1c1c1e]"
                  >
                    <p className="text-[12px] font-semibold truncate">{item.title}</p>
                    <p className="text-[10.5px] text-[#8e8e93] truncate">{item.location}</p>
                  </button>
                ))}
              </div>
            </>
          )}

          {activeTab && (
            <div className="mt-auto pt-3 border-t border-black/[0.06] space-y-1.5">
              <p className="text-[10.5px] text-[#8e8e93] px-1 truncate">
                Map ID: {mapId || "Default"}
              </p>
              <button
                type="button"
                onClick={() =>
                  onOpenRecord?.(
                    "calendar",
                    { token: Date.now(), kind: "new-event", title: `Visit ${activeTab.title}` },
                    "Ready to schedule in Calendar"
                  )
                }
                className="w-full h-8 px-2.5 rounded-lg bg-[#1f6b45] hover:bg-[#185538] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Add Event Here
              </button>
            </div>
          )}
        </aside>

        <div className="flex-1 min-w-0 relative flex flex-col bg-[#e9edf0]">
          {/* Toolbar */}
          <div className="shrink-0 px-3 py-2 bg-white/90 border-b border-black/[0.06] flex items-center justify-between gap-2 z-[2]">
            <div className="min-w-0 flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#1f6b45] shrink-0" />
              <div className="min-w-0">
                <p className="text-[12.5px] font-semibold truncate">{activeTab?.title}</p>
                <p className="text-[10.5px] text-[#8e8e93] truncate">
                  {activeTab?.address} ({activeTab?.lat.toFixed(4)}, {activeTab?.lng.toFixed(4)})
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div
                className="pc-seg flex rounded-lg bg-[#ececea] p-0.5"
                role="group"
                aria-label="Map style"
              >
                {(
                  [
                    ["roadmap", "Map"],
                    ["satellite", "Satellite"],
                    ["hybrid", "Hybrid"],
                    ["terrain", "Terrain"],
                  ] as const
                ).map(([type, label]) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => patchActiveTab({ mapType: type })}
                    className={`h-6 px-2.5 rounded-md text-[11px] font-semibold ${
                      activeTab?.mapType === type
                        ? "bg-[#1f6b45] text-white"
                        : "text-[#3a3a3c]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex items-center rounded-lg border border-black/[0.08] bg-white overflow-hidden">
                <button
                  type="button"
                  aria-label="Zoom out"
                  onClick={() =>
                    patchActiveTab({ zoom: Math.max(2, (activeTab?.zoom || 12) - 1) })
                  }
                  className="w-7 h-6 inline-flex items-center justify-center hover:bg-black/[0.05]"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label="Recenter map"
                  onClick={() => mapRef.current?.panTo({ lat: activeTab.lat, lng: activeTab.lng })}
                  className="w-7 h-6 inline-flex items-center justify-center border-x border-black/[0.06] hover:bg-black/[0.05]"
                >
                  <LocateFixed className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label="Zoom in"
                  onClick={() =>
                    patchActiveTab({ zoom: Math.min(20, (activeTab?.zoom || 12) + 1) })
                  }
                  className="w-7 h-6 inline-flex items-center justify-center hover:bg-black/[0.05]"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 relative">
            <div ref={canvasRef} className="w-full h-full" />
            {sdkState !== "ready" && (
              <div className="absolute inset-0 flex items-center justify-center p-6 bg-black/5 backdrop-blur-sm">
                <div className="max-w-md rounded-2xl bg-white border border-black/[0.08] p-5 shadow-xl text-center space-y-2">
                  <MapPin className="w-7 h-7 mx-auto text-[#1f6b45]" />
                  <h3 className="text-[15px] font-semibold">
                    {sdkState === "loading" ? "Loading Google Maps…" : "Google Maps unavailable"}
                  </h3>
                  <p className="text-[12px] text-[#6e6e73] leading-relaxed">
                    {sdkError || "Connecting with your configured Map ID."}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
