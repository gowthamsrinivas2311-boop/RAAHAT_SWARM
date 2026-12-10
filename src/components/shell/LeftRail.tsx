"use client";

import React, { useState } from "react";
import {
  PanelLeftClose,
  AlertTriangle,
  Flame,
  ArrowUpCircle,
  Clock,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import type { ReliefCenterPoint } from "@/components/map/RaahatMap";
import type { DemoScenario } from "@/lib/schemas";
import { computeSlaStatus } from "@/lib/metrics";
import TelegramCard from "./TelegramCard";

export interface ReliefRequestRow {
  id: string;
  center_id: string;
  item: string;
  qty: number;
  priority: number;
  status: string;
  created_at: string;
}

interface LeftRailProps {
  sessionId: string;
  centers: ReliefCenterPoint[];
  requests: ReliefRequestRow[];
  scenario: DemoScenario;
  onScenarioChange: (s: DemoScenario) => void;
  centerId: string;
  onCenterChange: (id: string) => void;
  item: string;
  onItemChange: (item: string) => void;
  qty: number;
  onQtyChange: (qty: number) => void;
  priority: number;
  onPriorityChange: (p: number) => void;
  showHazards: boolean;
  onToggleHazards: (v: boolean) => void;
  showRoutes: boolean;
  onToggleRoutes: (v: boolean) => void;
  showGuide: boolean;
  onToggleGuide: (v: boolean) => void;
  busy: boolean;
  onRunDemo: () => void;
  onInjectHazard: () => void;
  onResetDemo: () => void;
  onSubmitRequest: (e: React.FormEvent) => void;
  onFocusCenter: (center: ReliefCenterPoint) => void;
  onCollapse?: () => void;
}

export default function LeftRail({
  sessionId,
  centers,
  requests,
  scenario,
  onScenarioChange,
  centerId,
  onCenterChange,
  item,
  onItemChange,
  qty,
  onQtyChange,
  priority,
  onPriorityChange,
  showHazards,
  onToggleHazards,
  showRoutes,
  onToggleRoutes,
  showGuide,
  onToggleGuide,
  busy,
  onRunDemo,
  onInjectHazard,
  onResetDemo,
  onSubmitRequest,
  onFocusCenter,
  onCollapse,
}: LeftRailProps) {
  const [dispatchOpen, setDispatchOpen] = useState(true);
  const [queueOpen, setQueueOpen] = useState(true);
  const [telegramOpen, setTelegramOpen] = useState(false);

  const centerMap = new Map(centers.map((c) => [c.id, c]));

  return (
    <div className="h-full overflow-y-auto p-3 space-y-3 bg-[var(--panel)] text-[var(--ink)] flex flex-col justify-between">
      <div className="space-y-3">
        {onCollapse && (
          <div className="flex items-center justify-between">
            <span className="font-mono-tabular text-xs uppercase text-[var(--ink-muted)]">
              OPERATIONS CONTROL
            </span>
            <button
              type="button"
              onClick={onCollapse}
              aria-label="Collapse operations rail"
              className="h-8 px-2 text-xs btn-secondary flex items-center gap-1"
            >
              <PanelLeftClose className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hide</span>
            </button>
          </div>
        )}

        {/* 01 DISPATCH (open by default) */}
        <section aria-labelledby="dispatch-heading" className="space-y-2">
          <button
            type="button"
            id="dispatch-heading"
            aria-expanded={dispatchOpen}
            onClick={() => setDispatchOpen((o) => !o)}
            className="section-header-rule w-full flex items-center justify-between cursor-pointer"
          >
            <span>01 DISPATCH</span>
            {dispatchOpen ? (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          {dispatchOpen && (
            <div className="space-y-2.5 pt-1">
              <label className="block text-sm space-y-1">
                <span className="font-bold text-[11px] uppercase text-[var(--ink-muted)]">
                  Demo Scenario
                </span>
                <select
                  value={scenario}
                  onChange={(e) =>
                    onScenarioChange(e.target.value as DemoScenario)
                  }
                  className="w-full h-10 bg-[var(--panel-raised)] text-[var(--ink)] border border-[var(--border)] rounded-[2px] px-2.5 text-xs font-bold"
                >
                  <option value="assam_flood">
                    Assam Floods (Brahmaputra · Nalbari)
                  </option>
                  <option value="kerala_flood">
                    Kerala Floods (Kochi &amp; Alappuzha)
                  </option>
                  <option value="odisha_cyclone">
                    Odisha Cyclone (Sample Track · Puri &amp; Ganjam)
                  </option>
                </select>
              </label>

              <button
                type="button"
                onClick={onRunDemo}
                disabled={busy}
                className="btn-primary w-full h-10 px-4 text-xs disabled:opacity-60"
              >
                {busy ? "RUNNING SWARM..." : "RUN DEMO SCENARIO"}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onInjectHazard}
                  disabled={busy}
                  className="btn-hazard h-10 px-2 text-xs disabled:opacity-60"
                >
                  INJECT HAZARD
                </button>
                <button
                  type="button"
                  onClick={onResetDemo}
                  disabled={busy}
                  className="btn-secondary h-10 px-2 text-xs disabled:opacity-60"
                >
                  RESET DEMO
                </button>
              </div>

              <div className="px-2.5 py-2 bg-[var(--panel-raised)] border border-[var(--border)] rounded-[2px] flex items-center justify-between text-xs">
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showHazards}
                    onChange={(e) => onToggleHazards(e.target.checked)}
                    className="w-4 h-4 accent-[#FF8A1F]"
                  />
                  <span>Hazards</span>
                </label>
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showRoutes}
                    onChange={(e) => onToggleRoutes(e.target.checked)}
                    className="w-4 h-4 accent-[#FF8A1F]"
                  />
                  <span>Routes</span>
                </label>
              </div>

              {/* New Relief Request Form */}
              <form
                onSubmit={onSubmitRequest}
                className="p-2.5 bg-[var(--panel-raised)] border border-[var(--border)] rounded-[2px] space-y-2"
              >
                <div className="font-display text-[11px] uppercase text-[var(--ink)]">
                  NEW RELIEF REQUEST
                </div>

                <label className="block space-y-1">
                  <span className="font-bold text-[11px] uppercase text-[var(--ink-muted)]">
                    Relief Center
                  </span>
                  <select
                    value={centerId}
                    onChange={(e) => onCenterChange(e.target.value)}
                    className="w-full h-9 bg-[var(--panel)] text-[var(--ink)] border border-[var(--border)] rounded-[2px] px-2 text-xs font-medium"
                  >
                    {centers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.state ?? c.region})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="font-bold text-[11px] uppercase text-[var(--ink-muted)]">
                      Item
                    </span>
                    <select
                      value={item}
                      onChange={(e) => onItemChange(e.target.value)}
                      className="w-full h-9 bg-[var(--panel)] text-[var(--ink)] border border-[var(--border)] rounded-[2px] px-2 text-xs font-medium"
                    >
                      <option value="water_kits">Water Kits</option>
                      <option value="food_packs">Food Packs</option>
                      <option value="medical_kits">Medical Kits</option>
                      <option value="blankets">Blankets</option>
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="font-bold text-[11px] uppercase text-[var(--ink-muted)]">
                      Qty
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={2000}
                      value={qty}
                      onChange={(e) => onQtyChange(Number(e.target.value))}
                      className="w-full h-9 bg-[var(--panel)] text-[var(--ink)] border border-[var(--border)] rounded-[2px] px-2 text-xs font-mono-tabular"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="font-bold text-[11px] uppercase text-[var(--ink-muted)]">
                    Priority
                  </span>
                  <select
                    value={priority}
                    onChange={(e) => onPriorityChange(Number(e.target.value))}
                    className="w-full h-9 bg-[var(--panel)] text-[var(--ink)] border border-[var(--border)] rounded-[2px] px-2 text-xs font-medium"
                  >
                    <option value={1}>Critical (60m sim SLA)</option>
                    <option value={2}>High (120m sim SLA)</option>
                    <option value={3}>Normal (240m sim SLA)</option>
                  </select>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="btn-secondary w-full h-10 px-3 text-xs disabled:opacity-60"
                >
                  DISPATCH SWARM
                </button>
              </form>
            </div>
          )}
        </section>

        {/* 02 REQUEST QUEUE */}
        <section aria-labelledby="queue-heading" className="space-y-2">
          <button
            type="button"
            id="queue-heading"
            aria-expanded={queueOpen}
            onClick={() => setQueueOpen((o) => !o)}
            className="section-header-rule w-full flex items-center justify-between cursor-pointer"
          >
            <span>02 REQUEST QUEUE ({requests.length})</span>
            {queueOpen ? (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          {queueOpen && (
            <div className="space-y-1.5">
              {requests.length === 0 ? (
                <div className="text-xs text-[var(--ink-muted)]">
                  No active requests in queue.
                </div>
              ) : (
                requests.map((r) => {
                  const center = centerMap.get(r.center_id);
                  const sla = computeSlaStatus({
                    priority: r.priority,
                    createdAt: r.created_at,
                    status: r.status,
                  });
                  const priLabel =
                    r.priority === 1
                      ? "CRITICAL"
                      : r.priority === 2
                        ? "HIGH"
                        : "NORMAL";
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => center && onFocusCenter(center)}
                      className="w-full text-left p-2 bg-[var(--panel-raised)] border border-[var(--border)] rounded-[2px] hover:border-[var(--accent)] cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 text-[10px] font-display uppercase px-1.5 py-0.5 rounded-[2px] bg-[#0F1B33] text-white">
                          {r.priority === 1 ? (
                            <Flame className="w-3 h-3 text-[#FF4545]" aria-hidden="true" />
                          ) : (
                            <ArrowUpCircle className="w-3 h-3 text-[#FFD23F]" aria-hidden="true" />
                          )}
                          {priLabel}
                        </span>
                        <span className="font-mono-tabular text-[11px] uppercase font-bold">
                          {r.status}
                        </span>
                      </div>
                      <div className="text-xs font-bold">
                        {r.qty} {r.item.replace("_", " ")} →{" "}
                        {center?.name ?? r.center_id.slice(0, 8)}
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                        {sla.breached ? (
                          <span className="inline-flex items-center gap-1 text-[var(--hazard)] font-bold">
                            <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                            SLA BREACHED
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[var(--ink-muted)]">
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            SLA {sla.remainingSimMin}m sim left
                          </span>
                        )}
                        <span className="underline text-[var(--accent-text)]">
                          Focus
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </section>

        {/* 03 TELEGRAM */}
        <section aria-labelledby="tg-accordion-heading" className="space-y-2">
          <button
            type="button"
            id="tg-accordion-heading"
            aria-expanded={telegramOpen}
            onClick={() => setTelegramOpen((o) => !o)}
            className="section-header-rule w-full flex items-center justify-between cursor-pointer"
          >
            <span>03 TELEGRAM</span>
            {telegramOpen ? (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          {telegramOpen && <TelegramCard sessionId={sessionId} />}
        </section>

        {/* HOW TO USE (collapsed one-line accordion) */}
        <section aria-labelledby="guide-heading" className="space-y-2">
          <button
            type="button"
            id="guide-heading"
            aria-expanded={showGuide}
            onClick={() => onToggleGuide(!showGuide)}
            className="section-header-rule w-full flex items-center justify-between cursor-pointer"
          >
            <span>HOW TO USE</span>
            {showGuide ? (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          {showGuide && (
            <ol className="list-decimal list-inside space-y-1 text-xs text-[var(--ink-muted)] p-2 bg-[var(--panel-raised)] border border-[var(--border)] rounded-[2px]">
              <li>Pick a scenario &amp; click RUN DEMO SCENARIO.</li>
              <li>Watch the 5 agents coordinate in the bottom log.</li>
              <li>Toggle &ldquo;Show reasoning&rdquo; in the right rail.</li>
              <li>Optionally link Telegram for live phone alerts.</li>
            </ol>
          )}
        </section>
      </div>

      {/* Sample Data Footnote at bottom of Left Rail */}
      <div className="pt-3 border-t border-[var(--border)]/40 text-[11px] font-mono-tabular text-[var(--ink-muted)]">
        Sample data &amp; simulated telemetry (not live operational feed).
      </div>
    </div>
  );
}
