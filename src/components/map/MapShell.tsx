"use client";

import dynamic from "next/dynamic";
import React, { useEffect, useState, useCallback, useRef, useMemo } from "react";
import {
  PanelLeftOpen,
  PanelRightOpen,
  Map as MapIcon,
  Sliders,
  Bell,
  Terminal,
  OctagonAlert,
} from "lucide-react";
import { getOrCreateClientSessionId } from "@/lib/session";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import type { AgentName, DemoScenario } from "@/lib/schemas";
import { computeImpactKpis } from "@/lib/metrics";
import {
  SEED_WAREHOUSES,
  SEED_RELIEF_CENTERS,
  SEED_VEHICLES,
  SEED_HAZARDS,
} from "@/data/seed-data";
import IntroSequence from "@/components/intro/IntroSequence";
import AppHeader from "@/components/shell/AppHeader";
import LeftRail, { type ReliefRequestRow } from "@/components/shell/LeftRail";
import RightRail, { type NotificationRow } from "@/components/shell/RightRail";
import BottomLogDock, { type AgentEventRow } from "@/components/shell/BottomLogDock";
import TableView from "@/components/map/TableView";
import SystemCheckModal from "@/components/shell/SystemCheckModal";
import type {
  WarehousePoint,
  ReliefCenterPoint,
  VehiclePoint,
  HazardFeature,
  DeliveryRoute,
  WeatherPointRow,
  SelectedEntity,
} from "./RaahatMap";

const RaahatMap = dynamic(() => import("./RaahatMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full bg-[var(--bg)] flex items-center justify-center font-mono-tabular text-xs text-[var(--ink-muted)]">
      INITIALIZING GEOSPATIAL COMMAND LAYER...
    </div>
  ),
});

export default function MapShell() {
  const [sessionId, setSessionId] = useState<string>("");
  const [warehouses, setWarehouses] = useState<WarehousePoint[]>([]);
  const [centers, setCenters] = useState<ReliefCenterPoint[]>([]);
  const [vehicles, setVehicles] = useState<VehiclePoint[]>([]);
  const [hazards, setHazards] = useState<HazardFeature[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryRoute[]>([]);
  const [requests, setRequests] = useState<ReliefRequestRow[]>([]);
  const [weatherPoints, setWeatherPoints] = useState<WeatherPointRow[]>([]);
  const [events, setEvents] = useState<AgentEventRow[]>([]);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);

  const [focusRegion, setFocusRegion] = useState<string | null>(null);
  const [focusCoords, setFocusCoords] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
  } | null>(null);
  const [showHazards, setShowHazards] = useState(true);
  const [showRoutes, setShowRoutes] = useState(true);
  const [showRivers, setShowRivers] = useState(true);
  const [showRainSurface, setShowRainSurface] = useState(true);
  const [showRoutingReasoning, setShowRoutingReasoning] = useState(true);
  const [showGuide, setShowGuide] = useState(false);
  const [tableOpen, setTableOpen] = useState(false);
  const [systemCheckOpen, setSystemCheckOpen] = useState(false);
  const [selectedEntity, setSelectedEntity] = useState<SelectedEntity | null>(
    null
  );

  // Run state machine: idle | running | succeeded | failed
  const [runState, setRunState] = useState<
    "idle" | "running" | "succeeded" | "failed"
  >("idle");
  const [runError, setRunError] = useState<string | null>(null);
  const [realtimeSubscribed, setRealtimeSubscribed] = useState(false);

  const [utcTime, setUtcTime] = useState("");
  const [loadingData, setLoadingData] = useState(true);
  const [usingFallback, setUsingFallback] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  // Theme & Intro state
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [showIntro, setShowIntro] = useState(false);
  const [introChecked, setIntroChecked] = useState(false);

  // Docked Layout state
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [logHeight, setLogHeight] = useState(170);
  const [mobileTab, setMobileTab] = useState<"map" | "dispatch" | "feed" | "log">("map");

  // Scenario & Request form state
  const [scenario, setScenario] = useState<DemoScenario>("assam_flood");
  const [centerId, setCenterId] = useState("");
  const [item, setItem] = useState("water_kits");
  const [qty, setQty] = useState(200);
  const [priority, setPriority] = useState(1);

  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setSessionId(getOrCreateClientSessionId());

    const currentTheme =
      document.documentElement.getAttribute("data-theme") === "dark"
        ? "dark"
        : "light";
    setTheme(currentTheme);

    const introDisabled = process.env.NEXT_PUBLIC_DISABLE_INTRO === "true";
    const seen =
      typeof window !== "undefined" &&
      window.sessionStorage.getItem("raahat-intro-seen") === "true";

    if (!introDisabled && !seen) {
      setShowIntro(true);
    }
    setIntroChecked(true);
  }, []);

  useEffect(() => {
    const updateClock = () =>
      setUtcTime(new Date().toISOString().slice(11, 19) + " UTC");
    updateClock();
    const id = setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "light" ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", next);
      try {
        window.localStorage.setItem("raahat-theme", next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleIntroComplete = useCallback(() => {
    try {
      window.sessionStorage.setItem("raahat-intro-seen", "true");
    } catch {
      // ignore
    }
    setShowIntro(false);
    setTimeout(() => {
      mainRef.current?.focus();
    }, 30);
  }, []);

  const handleReplayIntro = useCallback(() => {
    setShowIntro(true);
  }, []);

  // Auto-expand log dock when first event of a mission arrives
  useEffect(() => {
    if (events.length > 0 && logHeight < 110) {
      setLogHeight(170);
    }
  }, [events.length, logHeight]);

  // Helper to poll session telemetry (used on initial load + Realtime fallback)
  const pollSessionTelemetry = useCallback(async () => {
    if (!sessionId) return;
    try {
      const supabase = getSupabaseBrowserClient();
      const [vRes, dRes, eRes, nRes, rRes] = await Promise.all([
        supabase
          .from("vehicles")
          .select("id, callsign, state, region, lat, lng, status, capacity, bearing"),
        supabase
          .from("deliveries")
          .select("id, request_id, vehicle_id, status, eta_min, route, route_candidates, created_at")
          .eq("session_id", sessionId),
        supabase
          .from("agent_events")
          .select("id, agent, level, message, meta, created_at")
          .eq("session_id", sessionId)
          .order("created_at", { ascending: true })
          .limit(100),
        supabase
          .from("notifications")
          .select("id, recipient_label, channel, body, status, created_at")
          .eq("session_id", sessionId)
          .order("created_at", { ascending: false })
          .limit(30),
        supabase
          .from("relief_requests")
          .select("id, center_id, item, qty, priority, status, created_at")
          .eq("session_id", sessionId)
          .order("priority", { ascending: true }),
      ]);
      if (vRes.data && vRes.data.length > 0) setVehicles(vRes.data);
      if (dRes.data) setDeliveries(dRes.data as DeliveryRoute[]);
      if (eRes.data) setEvents(eRes.data as AgentEventRow[]);
      if (nRes.data) setNotifications(nRes.data as NotificationRow[]);
      if (rRes.data) setRequests(rRes.data as ReliefRequestRow[]);
    } catch {
      // non-fatal
    }
  }, [sessionId]);

  // Prefetch & Realtime
  useEffect(() => {
    if (!sessionId) return;
    let active = true;

    async function loadAll() {
      setLoadingData(true);
      setLoadError(null);
      try {
        const supabase = getSupabaseBrowserClient();
        const [wRes, cRes, vRes, hRes, dRes, rRes, wpRes, eRes, nRes] =
          await Promise.all([
            supabase.from("warehouses").select("id, name, state, region, lat, lng"),
            supabase
              .from("relief_centers")
              .select("id, name, state, region, lat, lng, population_affected"),
            supabase
              .from("vehicles")
              .select("id, callsign, state, region, lat, lng, status, capacity, bearing"),
            supabase
              .from("hazards")
              .select("id, region, state, type, severity, geojson, active")
              .eq("active", true)
              .or(`session_id.is.null,session_id.eq.${sessionId}`),
            supabase
              .from("deliveries")
              .select("id, request_id, vehicle_id, status, eta_min, route, route_candidates, created_at")
              .eq("session_id", sessionId),
            supabase
              .from("relief_requests")
              .select("id, center_id, item, qty, priority, status, created_at")
              .eq("session_id", sessionId)
              .order("priority", { ascending: true }),
            supabase
              .from("weather_points")
              .select("id, name, state, region, lat, lng, precipitation, wind_speed, risk_score, updated_at"),
            supabase
              .from("agent_events")
              .select("id, agent, level, message, meta, created_at")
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
        if (rRes.data) setRequests(rRes.data as ReliefRequestRow[]);
        if (wpRes.data) setWeatherPoints(wpRes.data as WeatherPointRow[]);
        if (eRes.data) setEvents(eRes.data as AgentEventRow[]);
        if (nRes.data) setNotifications(nRes.data as NotificationRow[]);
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
          event: "*",
          schema: "public",
          table: "relief_requests",
          filter: `session_id=eq.${sessionId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            setRequests((prev) => [...prev, payload.new as ReliefRequestRow]);
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as ReliefRequestRow;
            setRequests((prev) =>
              prev.map((r) => (r.id === updated.id ? updated : r))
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
          setEvents((prev) => [...prev, payload.new as AgentEventRow]);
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
          setNotifications((prev) => [payload.new as NotificationRow, ...prev]);
        }
      )
      .subscribe((status) => {
        setRealtimeSubscribed(status === "SUBSCRIBED");
      });

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [sessionId, centerId, retryNonce]);

  // Realtime fallback polling: if not SUBSCRIBED or while running without events, poll every 2s
  useEffect(() => {
    if (!sessionId) return;
    if (runState !== "running" && realtimeSubscribed) return;
    if (runState !== "running") return;

    const timer = setInterval(() => {
      pollSessionTelemetry();
    }, 2000);
    return () => clearInterval(timer);
  }, [sessionId, runState, realtimeSubscribed, pollSessionTelemetry]);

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

  const busy = runState === "running";

  const handleRunDemo = useCallback(async () => {
    if (!sessionId || busy) return;
    setRunState("running");
    setRunError(null);
    setEvents([]);
    setDeliveries([]);
    setRequests([]);
    setNotifications([]);
    if (logHeight < 110) setLogHeight(170);

    const regionMap: Record<DemoScenario, string> = {
      assam_flood: "assam",
      kerala_flood: "kerala",
      odisha_cyclone: "east",
    };
    setFocusRegion(regionMap[scenario]);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25_000);

    try {
      const res = await fetch("/api/demo/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, scenario }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(
          errBody.message || errBody.error || `Request failed (${res.status})`
        );
      }
      await pollSessionTelemetry();
      setRunState("succeeded");
    } catch (err) {
      const msg =
        err instanceof Error && err.name === "AbortError"
          ? "Mission timed out after 25 seconds. Please retry."
          : err instanceof Error
            ? err.message
            : "Failed to run demo scenario.";
      setRunError(msg);
      setRunState("failed");
      await pollSessionTelemetry();
    } finally {
      clearTimeout(timeoutId);
    }
  }, [sessionId, busy, scenario, logHeight, pollSessionTelemetry]);

  const handleResetDemo = useCallback(async () => {
    if (!sessionId || busy) return;
    setRunState("running");
    setRunError(null);
    try {
      await fetch("/api/demo/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      setEvents([]);
      setDeliveries([]);
      setRequests([]);
      setNotifications([]);
      setHazards([]);
      setRunState("idle");
    } catch {
      setRunState("failed");
    }
  }, [sessionId, busy]);

  const handleInjectHazard = useCallback(async () => {
    if (!sessionId || busy) return;
    setRunState("running");
    setRunError(null);
    try {
      const res = await fetch("/api/hazards/inject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          region: "northeast",
          state: "Assam",
          lat: 26.28,
          lng: 91.62,
          radiusKm: 5,
          severity: 3,
          type: "flood",
        }),
      });
      if (!res.ok) throw new Error("Failed to inject hazard");
      setFocusRegion("assam");
      await pollSessionTelemetry();
      setRunState("succeeded");
    } catch (err) {
      setRunError(err instanceof Error ? err.message : "Hazard inject failed");
      setRunState("failed");
    }
  }, [sessionId, busy, pollSessionTelemetry]);

  const handleSubmitRequest = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!sessionId || !centerId || busy) return;
      setRunState("running");
      setRunError(null);
      const selectedCenter = centers.find((c) => c.id === centerId);
      if (selectedCenter) {
        setFocusCoords({
          lat: selectedCenter.lat,
          lng: selectedCenter.lng,
          zoom: 8.5,
        });
      }
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 25_000);
      try {
        const res = await fetch("/api/orchestrate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            centerId,
            item,
            qty: Number(qty),
            priority: Number(priority),
          }),
          signal: controller.signal,
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.message || errBody.error || "Dispatch failed");
        }
        await pollSessionTelemetry();
        setRunState("succeeded");
      } catch (err) {
        setRunError(err instanceof Error ? err.message : "Dispatch failed");
        setRunState("failed");
      } finally {
        clearTimeout(timeoutId);
      }
    },
    [sessionId, centerId, item, qty, priority, busy, centers, pollSessionTelemetry]
  );

  const enRouteCount = vehicles.filter((v) => v.status === "en_route").length;
  const activeAgent: AgentName | null =
    events.length > 0 ? events[events.length - 1].agent : null;

  const kpis = useMemo(
    () =>
      computeImpactKpis({
        requests,
        deliveries: deliveries as Array<{
          id: string;
          request_id: string;
          status: string;
          eta_min: number;
          route_candidates?: Array<{ status: "chosen" | "rejected" }>;
        }>,
      }),
    [requests, deliveries]
  );

  return (
    <>
      <IntroSequence open={showIntro} onComplete={handleIntroComplete} />

      <div
        // @ts-expect-error React 19 supports inert string/boolean
        inert={showIntro ? "" : undefined}
        style={{
          visibility: !introChecked || showIntro ? "hidden" : "visible",
        }}
        className="w-screen h-screen overflow-hidden flex flex-col bg-[var(--bg)] text-[var(--ink)]"
      >
        <AppHeader
          activeAgent={activeAgent}
          busy={busy}
          theme={theme}
          onToggleTheme={toggleTheme}
          onReplayIntro={handleReplayIntro}
          onShowGuide={() => {
            setShowGuide(true);
            setLeftOpen(true);
            setMobileTab("dispatch");
          }}
          onOpenSystemCheck={() => setSystemCheckOpen(true)}
          utcTime={utcTime}
        />

        {/* Accessible Error Toast on Run Failure */}
        {runError && (
          <div
            role="alert"
            className="bg-[var(--hazard)] text-[var(--hazard-ink)] border-b border-[var(--border)] px-4 py-2 flex items-center justify-between text-xs font-display uppercase shrink-0"
          >
            <span className="flex items-center gap-2">
              <OctagonAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{runError}</span>
            </span>
            <button
              type="button"
              onClick={handleRunDemo}
              className="px-3 py-1 bg-[var(--panel)] text-[var(--ink)] border border-[var(--border)] rounded-[2px] cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {(usingFallback || loadError || loadingData) && (
          <div
            role="status"
            aria-live="polite"
            className="bg-[var(--panel-raised)] border-b border-[var(--border)] px-4 py-1 flex items-center justify-between text-xs font-mono-tabular shrink-0"
          >
            <span className="font-bold text-[var(--warn)]">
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
                className="px-2.5 py-0.5 text-xs btn-secondary"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {/* DESKTOP DOCKED SHELL */}
        <div className="hidden lg:flex flex-1 min-h-0 flex-col">
          <div className="flex-1 min-h-0 flex">
            {leftOpen && (
              <aside
                aria-label="Operations & Dispatch Controls"
                className="w-[320px] shrink-0 h-full border-r border-[var(--border)] overflow-hidden"
              >
                <LeftRail
                  sessionId={sessionId}
                  centers={centers}
                  requests={requests}
                  scenario={scenario}
                  onScenarioChange={setScenario}
                  centerId={centerId}
                  onCenterChange={setCenterId}
                  item={item}
                  onItemChange={setItem}
                  qty={qty}
                  onQtyChange={setQty}
                  priority={priority}
                  onPriorityChange={setPriority}
                  showHazards={showHazards}
                  onToggleHazards={setShowHazards}
                  showRoutes={showRoutes}
                  onToggleRoutes={setShowRoutes}
                  showGuide={showGuide}
                  onToggleGuide={setShowGuide}
                  busy={busy}
                  onRunDemo={handleRunDemo}
                  onInjectHazard={handleInjectHazard}
                  onResetDemo={handleResetDemo}
                  onSubmitRequest={handleSubmitRequest}
                  onFocusCenter={(c) =>
                    setFocusCoords({ lat: c.lat, lng: c.lng, zoom: 8.8 })
                  }
                  onCollapse={() => setLeftOpen(false)}
                />
              </aside>
            )}

            <main
              ref={mainRef}
              tabIndex={-1}
              aria-label="National Geospatial Operations Map"
              className="flex-1 min-w-0 h-full relative focus:outline-none"
            >
              {!leftOpen && (
                <button
                  type="button"
                  onClick={() => setLeftOpen(true)}
                  aria-label="Show operations rail"
                  className="absolute top-12 left-3 z-20 px-2.5 py-1.5 text-xs btn-secondary flex items-center gap-1.5"
                >
                  <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
                  <span>Controls</span>
                </button>
              )}

              {!rightOpen && (
                <button
                  type="button"
                  onClick={() => setRightOpen(true)}
                  aria-label="Show notifications and fleet rail"
                  className="absolute top-12 right-3 z-20 px-2.5 py-1.5 text-xs btn-secondary flex items-center gap-1.5"
                >
                  <PanelRightOpen className="w-4 h-4" aria-hidden="true" />
                  <span>Feed &amp; Fleet</span>
                </button>
              )}

              <RaahatMap
                theme={theme}
                warehouses={warehouses}
                centers={centers}
                vehicles={vehicles}
                hazards={hazards}
                deliveries={deliveries}
                weatherPoints={weatherPoints}
                focusRegion={focusRegion}
                focusCoords={focusCoords}
                showHazards={showHazards}
                showRoutes={showRoutes}
                showRivers={showRivers}
                showRainSurface={showRainSurface}
                showRoutingReasoning={showRoutingReasoning}
                onToggleRivers={() => setShowRivers((v) => !v)}
                onToggleRainSurface={() => setShowRainSurface((v) => !v)}
                onOpenTable={() => setTableOpen(true)}
                onSelectEntity={(ent) => setSelectedEntity(ent)}
              />
            </main>

            {rightOpen && (
              <aside
                aria-label="Notifications & Fleet Status"
                className="w-[340px] shrink-0 h-full border-l border-[var(--border)] overflow-hidden"
              >
                <RightRail
                  notifications={notifications}
                  vehicles={vehicles}
                  deliveries={deliveries}
                  kpis={kpis}
                  enRouteCount={enRouteCount}
                  selectedEntity={selectedEntity}
                  showRoutingReasoning={showRoutingReasoning}
                  onToggleRoutingReasoning={setShowRoutingReasoning}
                  onCollapse={() => setRightOpen(false)}
                />
              </aside>
            )}
          </div>

          <BottomLogDock
            events={events}
            height={logHeight}
            onHeightChange={setLogHeight}
          />
        </div>

        {/* MOBILE / TABLET SHELL */}
        <div className="flex lg:hidden flex-1 min-h-0 flex-col">
          <div className="flex-1 min-h-0 overflow-hidden relative">
            {mobileTab === "map" && (
              <main
                tabIndex={-1}
                aria-label="National Geospatial Operations Map"
                className="w-full h-full relative"
              >
                <RaahatMap
                  theme={theme}
                  warehouses={warehouses}
                  centers={centers}
                  vehicles={vehicles}
                  hazards={hazards}
                  deliveries={deliveries}
                  weatherPoints={weatherPoints}
                  focusRegion={focusRegion}
                  focusCoords={focusCoords}
                  showHazards={showHazards}
                  showRoutes={showRoutes}
                  showRivers={showRivers}
                  showRainSurface={showRainSurface}
                  showRoutingReasoning={showRoutingReasoning}
                  onToggleRivers={() => setShowRivers((v) => !v)}
                  onToggleRainSurface={() => setShowRainSurface((v) => !v)}
                  onOpenTable={() => setTableOpen(true)}
                  onSelectEntity={(ent) => setSelectedEntity(ent)}
                />
              </main>
            )}
            {mobileTab === "dispatch" && (
              <div className="w-full h-full overflow-y-auto">
                <LeftRail
                  sessionId={sessionId}
                  centers={centers}
                  requests={requests}
                  scenario={scenario}
                  onScenarioChange={setScenario}
                  centerId={centerId}
                  onCenterChange={setCenterId}
                  item={item}
                  onItemChange={setItem}
                  qty={qty}
                  onQtyChange={setQty}
                  priority={priority}
                  onPriorityChange={setPriority}
                  showHazards={showHazards}
                  onToggleHazards={setShowHazards}
                  showRoutes={showRoutes}
                  onToggleRoutes={setShowRoutes}
                  showGuide={showGuide}
                  onToggleGuide={setShowGuide}
                  busy={busy}
                  onRunDemo={handleRunDemo}
                  onInjectHazard={handleInjectHazard}
                  onResetDemo={handleResetDemo}
                  onSubmitRequest={handleSubmitRequest}
                  onFocusCenter={(c) => {
                    setMobileTab("map");
                    setFocusCoords({ lat: c.lat, lng: c.lng, zoom: 8.8 });
                  }}
                />
              </div>
            )}
            {mobileTab === "feed" && (
              <div className="w-full h-full overflow-y-auto">
                <RightRail
                  notifications={notifications}
                  vehicles={vehicles}
                  deliveries={deliveries}
                  kpis={kpis}
                  enRouteCount={enRouteCount}
                  selectedEntity={selectedEntity}
                  showRoutingReasoning={showRoutingReasoning}
                  onToggleRoutingReasoning={setShowRoutingReasoning}
                />
              </div>
            )}
            {mobileTab === "log" && (
              <div className="w-full h-full flex flex-col">
                <BottomLogDock
                  events={events}
                  height={420}
                  onHeightChange={() => {}}
                  fillParent
                />
              </div>
            )}
          </div>

          <nav
            aria-label="Mobile Navigation"
            className="grid grid-cols-4 border-t-2 border-[var(--border)] bg-[var(--header)] text-white shrink-0"
          >
            {[
              { id: "map", label: "Map", Icon: MapIcon },
              { id: "dispatch", label: "Dispatch", Icon: Sliders },
              { id: "feed", label: "Alerts", Icon: Bell },
              { id: "log", label: "Log", Icon: Terminal },
            ].map(({ id, label, Icon }) => {
              const active = mobileTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() =>
                    setMobileTab(id as "map" | "dispatch" | "feed" | "log")
                  }
                  className={`py-2.5 px-1 flex flex-col items-center gap-1 font-display text-[11px] uppercase cursor-pointer ${
                    active
                      ? "bg-[var(--accent)] text-[#0B1220]"
                      : "bg-[var(--header)] text-white"
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <TableView
          open={tableOpen}
          onClose={() => setTableOpen(false)}
          warehouses={warehouses}
          centers={centers}
          vehicles={vehicles}
          hazards={hazards}
          deliveries={deliveries}
        />

        <SystemCheckModal
          open={systemCheckOpen}
          onClose={() => setSystemCheckOpen(false)}
        />
      </div>
    </>
  );
}
