"use client";

import dynamic from "next/dynamic";
import React, { useEffect, useState, useCallback } from "react";
import { getOrCreateClientSessionId } from "@/lib/session";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import {
  SEED_WAREHOUSES,
  SEED_RELIEF_CENTERS,
  SEED_VEHICLES,
  SEED_HAZARDS,
} from "@/data/seed-data";
import type {
  WarehousePoint,
  ReliefCenterPoint,
  VehiclePoint,
  HazardFeature,
  DeliveryRoute,
} from "./RaahatMap";

const RaahatMap = dynamic(() => import("./RaahatMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full bg-[#07090c] flex items-center justify-center text-xs font-mono text-[#8b98a9]">
      INITIALIZING GEOSPATIAL COMMAND LAYER...
    </div>
  ),
});

interface AgentEvent {
  id: string;
  agent: "DRISHTI" | "BHANDAR" | "MARG" | "DOOT" | "SARATHI";
  level: "info" | "warn" | "critical";
  message: string;
  created_at: string;
}

interface NotificationItem {
  id: string;
  recipient_label: string;
  channel: "telegram" | "preview";
  body: string;
  status: "delivered" | "preview_only" | "failed";
  created_at: string;
}

const AGENTS: AgentEvent["agent"][] = [
  "DRISHTI",
  "BHANDAR",
  "MARG",
  "DOOT",
  "SARATHI",
];

const AGENT_COLORS: Record<AgentEvent["agent"], string> = {
  DRISHTI: "text-[#fbbf24] border-[#fbbf24]",
  BHANDAR: "text-[#34d399] border-[#34d399]",
  MARG: "text-[#22d3ee] border-[#22d3ee]",
  DOOT: "text-[#a78bfa] border-[#a78bfa]",
  SARATHI: "text-[#e6edf3] border-[#e6edf3]",
};

export default function MapShell() {
  const [sessionId, setSessionId] = useState<string>("");
  const [warehouses, setWarehouses] = useState<WarehousePoint[]>([]);
  const [centers, setCenters] = useState<ReliefCenterPoint[]>([]);
  const [vehicles, setVehicles] = useState<VehiclePoint[]>([]);
  const [hazards, setHazards] = useState<HazardFeature[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryRoute[]>([]);
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [focusRegion, setFocusRegion] = useState<string | null>(null);
  const [showHazards, setShowHazards] = useState(true);
  const [showRoutes, setShowRoutes] = useState(true);
  const [showGuide, setShowGuide] = useState(true);
  const [rightTab, setRightTab] = useState<"fleet" | "notifications">("notifications");
  const [busy, setBusy] = useState(false);
  const [utcTime, setUtcTime] = useState("");
  const [telegramUrl, setTelegramUrl] = useState<string | null>(null);
  const [bootDone, setBootDone] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [usingFallback, setUsingFallback] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  // New Request form state
  const [centerId, setCenterId] = useState("");
  const [item, setItem] = useState("water_kits");
  const [qty, setQty] = useState(200);

  useEffect(() => {
    setSessionId(getOrCreateClientSessionId());
    const timer = setTimeout(() => setBootDone(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const updateClock = () =>
      setUtcTime(new Date().toISOString().slice(11, 19) + " UTC");
    updateClock();
    const id = setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, []);

  // Load initial data + Realtime
  useEffect(() => {
    if (!sessionId) return;
    let active = true;

    async function loadAll() {
      setLoadingData(true);
      setLoadError(null);
      try {
        const supabase = getSupabaseBrowserClient();
        const [wRes, cRes, vRes, hRes, dRes, eRes, nRes] = await Promise.all([
          supabase.from("warehouses").select("id, name, region, lat, lng"),
          supabase
            .from("relief_centers")
            .select("id, name, region, lat, lng, population_affected"),
          supabase
            .from("vehicles")
            .select("id, callsign, region, lat, lng, status, capacity"),
          supabase
            .from("hazards")
            .select("id, region, type, severity, geojson, active")
            .eq("active", true)
            .or(`session_id.is.null,session_id.eq.${sessionId}`),
          supabase
            .from("deliveries")
            .select("id, status, eta_min, route")
            .eq("session_id", sessionId),
          supabase
            .from("agent_events")
            .select("id, agent, level, message, created_at")
            .eq("session_id", sessionId)
            .order("created_at", { ascending: true })
            .limit(100),
          supabase
            .from("notifications")
            .select("id, recipient_label, channel, body, status, created_at")
            .eq("session_id", sessionId)
            .order("created_at", { ascending: false })
            .limit(30),
        ]);

        if (!active) return;

        const hasLiveData =
          !wRes.error &&
          !cRes.error &&
          !vRes.error &&
          (wRes.data?.length ?? 0) > 0 &&
          (cRes.data?.length ?? 0) > 0 &&
          (vRes.data?.length ?? 0) > 0;

        if (hasLiveData) {
          setUsingFallback(false);
          setWarehouses(wRes.data!);
          setCenters(cRes.data!);
          if (cRes.data!.length > 0 && !centerId) setCenterId(cRes.data![0].id);
          setVehicles(vRes.data!);
          if (hRes.data) setHazards(hRes.data as HazardFeature[]);
        } else {
          setUsingFallback(true);
          setWarehouses(SEED_WAREHOUSES);
          setCenters(SEED_RELIEF_CENTERS);
          if (!centerId) setCenterId(SEED_RELIEF_CENTERS[0].id);
          setVehicles(SEED_VEHICLES);
          setHazards(SEED_HAZARDS);
        }

        if (dRes.data) setDeliveries(dRes.data as DeliveryRoute[]);
        if (eRes.data) setEvents(eRes.data as AgentEvent[]);
        if (nRes.data) setNotifications(nRes.data as NotificationItem[]);
      } catch {
        if (!active) return;
        setLoadError("Could not load data, retrying");
        setUsingFallback(true);
        setWarehouses(SEED_WAREHOUSES);
        setCenters(SEED_RELIEF_CENTERS);
        if (!centerId) setCenterId(SEED_RELIEF_CENTERS[0].id);
        setVehicles(SEED_VEHICLES);
        setHazards(SEED_HAZARDS);
      } finally {
        if (active) setLoadingData(false);
      }
    }

    loadAll();

    const supabase = getSupabaseBrowserClient();
    const channel = supabase
      .channel(`raahat-${sessionId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "vehicles" },
        (payload) => {
          if (payload.eventType === "UPDATE") {
            const updated = payload.new as VehiclePoint;
            setVehicles((prev) =>
              prev.map((v) => (v.id === updated.id ? updated : v))
            );
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "hazards" },
        (payload) => {
          const h = payload.new as HazardFeature & { session_id: string | null };
          if (h.session_id === null || h.session_id === sessionId) {
            setHazards((prev) => [...prev, h]);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "deliveries",
          filter: `session_id=eq.${sessionId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            setDeliveries((prev) => [...prev, payload.new as DeliveryRoute]);
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as DeliveryRoute;
            setDeliveries((prev) =>
              prev.map((d) => (d.id === updated.id ? updated : d))
            );
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "agent_events",
          filter: `session_id=eq.${sessionId}`,
        },
        (payload) => {
          setEvents((prev) => [...prev, payload.new as AgentEvent]);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `session_id=eq.${sessionId}`,
        },
        (payload) => {
          setNotifications((prev) => [payload.new as NotificationItem, ...prev]);
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [sessionId, centerId, retryNonce]);

  // Simulation tick while any delivery is en_route
  useEffect(() => {
    if (!sessionId) return;
    const hasActive = deliveries.some((d) => d.status === "en_route");
    if (!hasActive) return;

    const timer = setInterval(() => {
      fetch("/api/sim/tick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      }).catch(() => {});
    }, 1000);

    return () => clearInterval(timer);
  }, [sessionId, deliveries]);

  const handleRunDemo = useCallback(async () => {
    if (!sessionId || busy) return;
    setBusy(true);
    setEvents([]);
    setDeliveries([]);
    setNotifications([]);
    setFocusRegion("assam");
    try {
      await fetch("/api/demo/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
    } finally {
      setBusy(false);
    }
  }, [sessionId, busy]);

  const handleResetDemo = useCallback(async () => {
    if (!sessionId || busy) return;
    setBusy(true);
    try {
      await fetch("/api/demo/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      setEvents([]);
      setDeliveries([]);
      setNotifications([]);
      setHazards([]);
    } finally {
      setBusy(false);
    }
  }, [sessionId, busy]);

  const handleInjectHazard = useCallback(async () => {
    if (!sessionId || busy) return;
    setBusy(true);
    try {
      await fetch("/api/hazards/inject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          region: "assam",
          lat: 26.28,
          lng: 91.62,
          radiusKm: 4,
          severity: 3,
          type: "flood",
        }),
      });
      setFocusRegion("assam");
    } finally {
      setBusy(false);
    }
  }, [sessionId, busy]);

  const handleConnectTelegram = useCallback(async () => {
    if (!sessionId) return;
    const res = await fetch("/api/telegram/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId }),
    });
    if (res.ok) {
      const data = await res.json();
      setTelegramUrl(data.url);
    }
  }, [sessionId]);

  const handleSubmitRequest = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!sessionId || !centerId || busy) return;
      setBusy(true);
      const selectedCenter = centers.find((c) => c.id === centerId);
      if (selectedCenter) setFocusRegion(selectedCenter.region);
      try {
        await fetch("/api/orchestrate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            centerId,
            item,
            qty: Number(qty),
            priority: 1,
          }),
        });
      } finally {
        setBusy(false);
      }
    },
    [sessionId, centerId, item, qty, busy, centers]
  );

  const enRouteCount = vehicles.filter((v) => v.status === "en_route").length;
  const lastAgent = events.length > 0 ? events[events.length - 1].agent : null;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#07090c] text-[#e6edf3]">
      {/* Optional skippable boot sequence */}
      {!bootDone && (
        <div
          role="dialog"
          aria-label="Swarm Boot Sequence"
          className="absolute inset-0 z-50 bg-[#07090c]/95 flex flex-col items-center justify-center font-mono text-xs gap-3"
        >
          <div className="text-[#22d3ee] tracking-widest text-sm font-bold">
            RAAHAT SWARM // INITIALIZING 5 AGENTS
          </div>
          <div className="flex gap-2">
            {AGENTS.map((a) => (
              <span
                key={a}
                className={`px-2 py-1 border ${AGENT_COLORS[a]} motion-safe:animate-pulse`}
              >
                {a} ONLINE
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setBootDone(true)}
            className="mt-2 px-3 py-1 border border-[#1f2a37] text-[#8b98a9] hover:text-[#e6edf3]"
          >
            Skip
          </button>
        </div>
      )}

      {/* Top Bar */}
      <header className="absolute top-0 left-0 right-0 z-20 h-12 bg-[#0d1117]/95 border-b border-[#1f2a37] px-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-sm font-mono font-bold tracking-widest text-[#22d3ee]">
            RAAHAT SWARM
          </span>
          <div className="hidden lg:flex items-center gap-1.5 text-[10px] font-mono">
            {AGENTS.map((a) => {
              const isActive = busy && lastAgent === a;
              return (
                <span
                  key={a}
                  className={`px-1.5 py-0.5 border ${
                    isActive
                      ? AGENT_COLORS[a]
                      : "border-[#1f2a37] text-[#8b98a9]"
                  }`}
                >
                  {a}
                </span>
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono">
          <span className="hidden sm:inline text-[#8b98a9]">{utcTime}</span>
          <span className="text-[#8b98a9]">
            HAZARDS: <strong className="text-[#ef4444]">{hazards.length}</strong>
          </span>
          <span className="text-[#8b98a9]">
            EN ROUTE: <strong className="text-[#22d3ee]">{enRouteCount}</strong>
          </span>
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="px-2 py-1 border border-[#1f2a37] text-[#e6edf3] hover:border-[#22d3ee]"
          >
            {showGuide ? "Hide Guide" : "Demo Guide"}
          </button>
        </div>
      </header>

      {/* Fallback / Error / Loading Banner */}
      {(usingFallback || loadError || loadingData) && (
        <div
          role="status"
          aria-live="polite"
          className="absolute top-12 left-0 right-0 z-30 bg-[#0d1117]/95 border-b border-[#fbbf24] px-4 py-1.5 flex items-center justify-between text-xs font-mono"
        >
          <span className="text-[#fbbf24]">
            {loadingData
              ? "Loading live geospatial telemetry..."
              : loadError
                ? loadError
                : "Showing built-in demo data: live database unreachable"}
          </span>
          {!loadingData && (
            <button
              type="button"
              onClick={() => setRetryNonce((n) => n + 1)}
              className="px-2 py-0.5 border border-[#fbbf24] text-[#fbbf24] hover:bg-[#fbbf24]/10"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Left Control Panel */}
      <aside
        aria-label="Mission Controls"
        className="absolute top-14 left-3 z-20 w-72 max-h-[calc(100vh-12rem)] overflow-y-auto bg-[#0d1117]/95 border border-[#1f2a37] p-3 flex flex-col gap-2.5"
      >
        <button
          type="button"
          onClick={handleRunDemo}
          disabled={busy}
          className="w-full py-2 px-3 bg-[#22d3ee] text-[#07090c] font-mono text-xs font-bold uppercase tracking-wider hover:bg-[#67e8f9] disabled:opacity-50"
        >
          {busy ? "Running Swarm..." : "Run Demo Scenario"}
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleInjectHazard}
            disabled={busy}
            className="py-1.5 px-2 border border-[#ef4444] text-[#ef4444] font-mono text-[11px] uppercase hover:bg-[#ef4444]/10"
          >
            Inject Hazard
          </button>
          <button
            type="button"
            onClick={handleResetDemo}
            disabled={busy}
            className="py-1.5 px-2 border border-[#1f2a37] text-[#8b98a9] font-mono text-[11px] uppercase hover:border-[#e6edf3] hover:text-[#e6edf3]"
          >
            Reset Demo
          </button>
        </div>

        <button
          type="button"
          onClick={handleConnectTelegram}
          className="w-full py-1.5 px-2 border border-[#34d399] text-[#34d399] font-mono text-[11px] uppercase hover:bg-[#34d399]/10"
        >
          Connect Telegram Bot
        </button>

        {telegramUrl && (
          <div className="p-2 bg-[#07090c] border border-[#34d399] text-[11px] font-mono space-y-1">
            <div className="text-[#34d399]">One-tap Telegram Link:</div>
            <a
              href={telegramUrl}
              target="_blank"
              rel="noreferrer"
              className="block underline text-[#22d3ee] break-all"
            >
              {telegramUrl}
            </a>
          </div>
        )}

        {/* Layer Toggles */}
        <div className="border-t border-[#1f2a37] pt-2 flex items-center justify-between text-xs font-mono">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showHazards}
              onChange={(e) => setShowHazards(e.target.checked)}
            />
            <span>Hazards</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showRoutes}
              onChange={(e) => setShowRoutes(e.target.checked)}
            />
            <span>Routes</span>
          </label>
        </div>

        {/* New Relief Request Form */}
        <form
          onSubmit={handleSubmitRequest}
          className="border-t border-[#1f2a37] pt-2 flex flex-col gap-2"
        >
          <div className="text-[10px] font-mono uppercase tracking-widest text-[#8b98a9]">
            New Relief Request
          </div>
          <label className="text-xs flex flex-col gap-1">
            <span className="text-[#8b98a9]">Relief Center</span>
            <select
              value={centerId}
              onChange={(e) => setCenterId(e.target.value)}
              className="bg-[#07090c] border border-[#1f2a37] px-2 py-1 text-xs text-[#e6edf3]"
            >
              {centers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.region})
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs flex flex-col gap-1">
              <span className="text-[#8b98a9]">Item</span>
              <select
                value={item}
                onChange={(e) => setItem(e.target.value)}
                className="bg-[#07090c] border border-[#1f2a37] px-2 py-1 text-xs text-[#e6edf3]"
              >
                <option value="water_kits">Water Kits</option>
                <option value="food_packs">Food Packs</option>
                <option value="medical_kits">Medical Kits</option>
                <option value="blankets">Blankets</option>
              </select>
            </label>
            <label className="text-xs flex flex-col gap-1">
              <span className="text-[#8b98a9]">Qty</span>
              <input
                type="number"
                min={1}
                max={2000}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                className="bg-[#07090c] border border-[#1f2a37] px-2 py-1 text-xs text-[#e6edf3]"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="py-1.5 px-3 border border-[#22d3ee] text-[#22d3ee] font-mono text-xs uppercase hover:bg-[#22d3ee]/10"
          >
            Dispatch Swarm
          </button>
        </form>
      </aside>

      {/* Right Panel: Demo Guide + Notification Feed / Fleet */}
      <aside
        aria-label="Telemetry & Notifications"
        className="hidden md:flex absolute top-14 right-4 z-20 w-80 max-h-[calc(100vh-12rem)] flex-col gap-2"
      >
        {showGuide && (
          <div className="bg-[#0d1117]/95 border border-[#22d3ee] p-3 text-xs">
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-mono uppercase tracking-wider text-[#22d3ee] font-bold">
                How to use this demo
              </span>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="text-[#8b98a9] hover:text-[#e6edf3]"
              >
                ✕
              </button>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-[#8b98a9]">
              <li>
                Click <strong className="text-[#e6edf3]">Run Demo Scenario</strong>.
              </li>
              <li>Watch the 5 agents coordinate in the bottom log.</li>
              <li>Watch the vehicle move along the safe route on the map.</li>
              <li>Optionally link Telegram for live phone alerts.</li>
            </ol>
          </div>
        )}

        <div className="bg-[#0d1117]/95 border border-[#1f2a37] flex flex-col overflow-hidden">
          <div className="grid grid-cols-2 border-b border-[#1f2a37] font-mono text-[11px]">
            <button
              type="button"
              onClick={() => setRightTab("notifications")}
              className={`py-2 uppercase ${
                rightTab === "notifications"
                  ? "bg-[#1f2a37] text-[#22d3ee]"
                  : "text-[#8b98a9]"
              }`}
            >
              Notifications ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setRightTab("fleet")}
              className={`py-2 uppercase ${
                rightTab === "fleet"
                  ? "bg-[#1f2a37] text-[#22d3ee]"
                  : "text-[#8b98a9]"
              }`}
            >
              Fleet ({vehicles.length})
            </button>
          </div>

          <div
            aria-live="polite"
            className="p-3 max-h-64 overflow-y-auto space-y-2 text-xs"
          >
            {rightTab === "notifications" ? (
              notifications.length === 0 ? (
                <div className="text-[#8b98a9] font-mono">
                  No dispatch notifications yet.
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className="border border-[#1f2a37] bg-[#07090c] p-2 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-[#22d3ee]">{n.recipient_label}</span>
                      <span
                        className={
                          n.status === "delivered"
                            ? "text-[#34d399]"
                            : "text-[#fbbf24]"
                        }
                      >
                        {n.status === "delivered"
                          ? "Delivered via Telegram"
                          : "Preview only"}
                      </span>
                    </div>
                    <div className="text-[#e6edf3]">{n.body}</div>
                  </div>
                ))
              )
            ) : (
              vehicles.map((v) => (
                <div
                  key={v.id}
                  className="border border-[#1f2a37] bg-[#07090c] p-2 flex items-center justify-between font-mono text-[11px]"
                >
                  <span>
                    {v.callsign} ({v.region})
                  </span>
                  <span
                    className={
                      v.status === "en_route"
                        ? "text-[#22d3ee]"
                        : "text-[#34d399]"
                    }
                  >
                    {v.status.toUpperCase()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </aside>

      {/* Fullscreen Map */}
      <main className="w-full h-full">
        <RaahatMap
          warehouses={warehouses}
          centers={centers}
          vehicles={vehicles}
          hazards={hazards}
          deliveries={deliveries}
          focusRegion={focusRegion}
          showHazards={showHazards}
          showRoutes={showRoutes}
        />
      </main>

      {/* Bottom Agent Log */}
      <section
        aria-label="Agent Event Log"
        aria-live="polite"
        className="absolute bottom-0 left-0 right-0 z-20 h-36 bg-[#0d1117]/95 border-t border-[#1f2a37] px-4 py-2 overflow-y-auto font-mono text-xs"
      >
        <div className="text-[10px] uppercase tracking-widest text-[#8b98a9] mb-1">
          LIVE SWARM TELEMETRY // AGENT_EVENTS
        </div>
        {events.length === 0 ? (
          <div className="text-[#8b98a9]">
            Awaiting mission orders. Click &quot;Run Demo Scenario&quot; to begin.
          </div>
        ) : (
          <div className="space-y-1">
            {events.map((ev) => (
              <div key={ev.id} className="flex items-start gap-2">
                <span className="text-[#8b98a9] shrink-0">
                  {new Date(ev.created_at).toISOString().slice(11, 19)}Z
                </span>
                <span
                  className={`px-1.5 border text-[10px] shrink-0 ${AGENT_COLORS[ev.agent]}`}
                >
                  {ev.agent}
                </span>
                <span
                  className={
                    ev.level === "critical"
                      ? "text-[#ef4444]"
                      : ev.level === "warn"
                        ? "text-[#fbbf24]"
                        : "text-[#e6edf3]"
                  }
                >
                  {ev.message}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
