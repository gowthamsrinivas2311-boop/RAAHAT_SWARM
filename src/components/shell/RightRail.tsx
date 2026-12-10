"use client";

import React, { useState } from "react";
import { PanelRightClose, Bell, Truck, Route } from "lucide-react";
import type {
  DeliveryRoute,
  SelectedEntity,
  VehiclePoint,
} from "@/components/map/RaahatMap";
import { PERSONS_PER_KIT, type ImpactKpis } from "@/lib/metrics";

export interface NotificationRow {
  id: string;
  recipient_label: string;
  channel: "telegram" | "preview";
  body: string;
  status: "delivered" | "preview_only" | "failed";
  created_at: string;
}

interface RightRailProps {
  notifications: NotificationRow[];
  vehicles: VehiclePoint[];
  deliveries: DeliveryRoute[];
  kpis: ImpactKpis;
  enRouteCount: number;
  selectedEntity: SelectedEntity | null;
  showRoutingReasoning: boolean;
  onToggleRoutingReasoning: (v: boolean) => void;
  onCollapse?: () => void;
}

export default function RightRail({
  notifications,
  vehicles,
  deliveries,
  kpis,
  enRouteCount,
  selectedEntity,
  showRoutingReasoning,
  onToggleRoutingReasoning,
  onCollapse,
}: RightRailProps) {
  const [tab, setTab] = useState<"notifications" | "fleet">("notifications");

  const activeDelivery =
    (selectedEntity?.kind === "delivery"
      ? (selectedEntity.meta?.delivery as DeliveryRoute | undefined)
      : undefined) ?? deliveries[deliveries.length - 1];

  const routeCandidates = activeDelivery?.route_candidates ?? [];
  const rejectedList = routeCandidates.filter((c) => c.status === "rejected");
  const chosenCand = routeCandidates.find((c) => c.status === "chosen");

  const kpiTiles = [
    { label: "KITS DELIVERED", value: String(kpis.kitsDelivered) },
    {
      label: "SERVED (EST.)",
      value: String(kpis.peopleServedEst),
      title: `Estimated at ${PERSONS_PER_KIT} persons per kit`,
    },
    { label: "AVG RESPONSE", value: `${kpis.avgResponseTimeMin}m` },
    { label: "HAZARDS AVOIDED", value: String(kpis.hazardsAvoided) },
    { label: "REROUTES", value: String(kpis.reroutes) },
    { label: "EN ROUTE", value: String(enRouteCount) },
  ];

  return (
    <div className="h-full flex flex-col bg-[var(--panel)] text-[var(--ink)]">
      {/* Rail Header */}
      <div className="px-3 py-2 border-b border-[var(--border)] flex items-center justify-between bg-[var(--panel-raised)]">
        <span className="font-display text-xs uppercase text-[var(--ink)]">
          IMPACT &amp; TELEMETRY
        </span>
        {onCollapse && (
          <button
            type="button"
            onClick={onCollapse}
            aria-label="Collapse telemetry rail"
            className="h-8 px-2 text-xs btn-secondary flex items-center gap-1"
          >
            <PanelRightClose className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hide</span>
          </button>
        )}
      </div>

      {/* 2x3 IMPACT KPI Grid */}
      <div className="p-3 border-b border-[var(--border)]">
        <div className="grid grid-cols-3 gap-2">
          {kpiTiles.map((t) => (
            <div
              key={t.label}
              title={t.title}
              className="p-2 bg-[var(--panel-raised)] border border-[var(--border)] rounded-[2px]"
            >
              <div className="font-mono-tabular text-lg font-bold leading-tight text-[var(--ink)]">
                {t.value}
              </div>
              <div className="font-display text-[9px] uppercase text-[var(--ink-muted)] mt-0.5">
                {t.label}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Selected Entity / Why This Route */}
      {(selectedEntity || activeDelivery) && (
        <div className="p-3 border-b border-[var(--border)] bg-[var(--panel-raised)] space-y-2">
          {selectedEntity && (
            <div>
              <div className="font-display text-[10px] uppercase text-[var(--accent-text)]">
                SELECTED {selectedEntity.kind.toUpperCase()}
              </div>
              <div className="text-sm font-bold">{selectedEntity.title}</div>
              <div className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                {selectedEntity.subtitle}
              </div>
            </div>
          )}

          {activeDelivery && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-xs uppercase flex items-center gap-1">
                  <Route className="w-3.5 h-3.5" aria-hidden="true" />
                  WHY THIS ROUTE
                </span>
                <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showRoutingReasoning}
                    onChange={(e) => onToggleRoutingReasoning(e.target.checked)}
                    className="w-4 h-4 accent-[#FF8A1F]"
                  />
                  <span>Show reasoning</span>
                </label>
              </div>

              {showRoutingReasoning && (
                <div className="p-2 bg-[var(--panel)] border border-[var(--border)] rounded-[2px] text-xs space-y-1">
                  {rejectedList.length > 0 ? (
                    rejectedList.map((r, i) => (
                      <div key={i} className="text-[var(--hazard)] font-medium">
                        {r.label} rejected: crosses hazard{" "}
                        {String(r.rejectedByHazardId ?? "").slice(0, 6)} (
                        {r.distanceKm} km)
                      </div>
                    ))
                  ) : (
                    <div className="text-[var(--ink-muted)]">
                      Primary corridor clear of active hazards.
                    </div>
                  )}
                  {chosenCand && (
                    <div className="text-[var(--ok)] font-bold">
                      {chosenCand.label} chosen: {chosenCand.distanceKm} km, ~
                      {chosenCand.durationMin} min
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Short Non-Wrapping Tabs */}
      <div
        role="tablist"
        aria-label="Telemetry tabs"
        className="grid grid-cols-2 border-b border-[var(--border)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "notifications"}
          onClick={() => setTab("notifications")}
          className={`h-10 px-2 font-display text-xs uppercase whitespace-nowrap flex items-center justify-center gap-1.5 border-r border-[var(--border)] cursor-pointer ${
            tab === "notifications"
              ? "bg-[var(--accent)] text-[var(--accent-ink)]"
              : "bg-[var(--panel-raised)] text-[var(--ink)]"
          }`}
        >
          <Bell className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>ALERTS {notifications.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "fleet"}
          onClick={() => setTab("fleet")}
          className={`h-10 px-2 font-display text-xs uppercase whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer ${
            tab === "fleet"
              ? "bg-[var(--accent)] text-[var(--accent-ink)]"
              : "bg-[var(--panel-raised)] text-[var(--ink)]"
          }`}
        >
          <Truck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>FLEET {vehicles.length}</span>
        </button>
      </div>

      {/* Tab Content */}
      <div
        role="tabpanel"
        aria-live="polite"
        className="flex-1 overflow-y-auto p-3 space-y-2"
      >
        {tab === "notifications" ? (
          notifications.length === 0 ? (
            <div className="text-sm text-[var(--ink-muted)]">
              No dispatch alerts yet.
            </div>
          ) : (
            notifications.map((n) => (
              <article
                key={n.id}
                className="p-2.5 bg-[var(--panel-raised)] border border-[var(--border)] rounded-[2px] space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-mono-tabular">
                  <span className="font-bold text-[var(--ink)]">
                    {n.recipient_label}
                  </span>
                  <span
                    className="px-1.5 py-0.5 text-[10px] font-display uppercase rounded-[2px]"
                    style={{
                      backgroundColor:
                        n.status === "delivered" ? "#35D07F" : "#FFD23F",
                      color: "#0B1220",
                    }}
                  >
                    {n.status === "delivered" ? "Telegram" : "Preview"}
                  </span>
                </div>
                <p className="text-sm text-[var(--ink)]">{n.body}</p>
              </article>
            ))
          )
        ) : (
          <div className="space-y-1.5">
            {vehicles.map((v) => (
              <div
                key={v.id}
                className="p-2 bg-[var(--panel-raised)] border border-[var(--border)] rounded-[2px] flex items-center justify-between gap-2"
              >
                <div>
                  <div className="font-display text-xs uppercase text-[var(--ink)]">
                    {v.callsign}
                  </div>
                  <div className="font-mono-tabular text-[11px] text-[var(--ink-muted)]">
                    {(v.state ?? v.region).toUpperCase()} · CAP {v.capacity}
                  </div>
                </div>
                <span
                  className="px-2 py-0.5 text-[11px] font-display uppercase rounded-[2px]"
                  style={{
                    backgroundColor:
                      v.status === "en_route"
                        ? "#3DA5FF"
                        : v.status === "delivered"
                          ? "#FFD23F"
                          : "#35D07F",
                    color: "#0B1220",
                  }}
                >
                  {v.status.toUpperCase()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
