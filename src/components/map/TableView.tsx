"use client";

import React, { useMemo, useState } from "react";
import { X, Table as TableIcon } from "lucide-react";
import type {
  WarehousePoint,
  ReliefCenterPoint,
  VehiclePoint,
  HazardFeature,
  DeliveryRoute,
} from "./RaahatMap";

interface TableViewProps {
  open: boolean;
  onClose: () => void;
  warehouses: WarehousePoint[];
  centers: ReliefCenterPoint[];
  vehicles: VehiclePoint[];
  hazards: HazardFeature[];
  deliveries: DeliveryRoute[];
}

export default function TableView({
  open,
  onClose,
  warehouses,
  centers,
  vehicles,
  hazards,
  deliveries,
}: TableViewProps) {
  const [entityTab, setEntityTab] = useState<
    "vehicles" | "centers" | "depots" | "hazards" | "deliveries"
  >("vehicles");
  const [stateFilter, setStateFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const statesList = useMemo(() => {
    const set = new Set<string>();
    warehouses.forEach((w) => w.state && set.add(w.state));
    centers.forEach((c) => c.state && set.add(c.state));
    vehicles.forEach((v) => v.state && set.add(v.state));
    return ["ALL", ...Array.from(set).sort()];
  }, [warehouses, centers, vehicles]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Accessible National Operations Data Table"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-4xl max-h-[85vh] bg-[var(--panel)] text-[var(--ink)] border-2 border-[var(--border)] rounded-[2px] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 bg-[var(--header)] text-white border-b-2 border-[var(--border)] flex items-center justify-between">
          <div className="flex items-center gap-2 font-display uppercase text-sm">
            <TableIcon className="w-4 h-4 text-[#FF8A1F]" aria-hidden="true" />
            <span>National Operations Table View</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close table view"
            className="px-2.5 py-1 bg-[#FF8A1F] text-[#0B1220] border border-[#0B1220] font-display text-xs uppercase cursor-pointer"
          >
            <X className="w-4 h-4 inline mr-1" aria-hidden="true" />
            Close
          </button>
        </div>

        {/* Entity Tabs & Filters */}
        <div className="p-3 bg-[var(--panel-raised)] border-b-2 border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5" role="tablist">
            {[
              { id: "vehicles", label: `Vehicles (${vehicles.length})` },
              { id: "centers", label: `Relief Centers (${centers.length})` },
              { id: "depots", label: `Depots (${warehouses.length})` },
              { id: "hazards", label: `Hazards (${hazards.length})` },
              { id: "deliveries", label: `Deliveries (${deliveries.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={entityTab === t.id}
                onClick={() => setEntityTab(t.id as typeof entityTab)}
                className={`px-2.5 py-1 text-xs font-display uppercase border-2 border-[var(--border)] cursor-pointer ${
                  entityTab === t.id
                    ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                    : "bg-[var(--panel)] text-[var(--ink)]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label className="flex items-center gap-1">
              <span className="font-bold uppercase text-[var(--ink-muted)]">
                State:
              </span>
              <select
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
                className="bg-[var(--panel)] border-2 border-[var(--border)] px-2 py-1 text-xs"
              >
                {statesList.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1">
              <span className="font-bold uppercase text-[var(--ink-muted)]">
                Status:
              </span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-[var(--panel)] border-2 border-[var(--border)] px-2 py-1 text-xs"
              >
                <option value="ALL">ALL</option>
                <option value="idle">idle</option>
                <option value="en_route">en_route</option>
                <option value="delivered">delivered</option>
              </select>
            </label>
          </div>
        </div>

        {/* Table Body */}
        <div className="flex-1 overflow-auto p-3">
          {entityTab === "vehicles" && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-[var(--border)] font-display text-xs uppercase">
                  <th className="py-2 px-2">Callsign</th>
                  <th className="py-2 px-2">State</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 px-2">Capacity</th>
                  <th className="py-2 px-2">Coords</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]/30">
                {vehicles
                  .filter(
                    (v) =>
                      (stateFilter === "ALL" || v.state === stateFilter) &&
                      (statusFilter === "ALL" || v.status === statusFilter)
                  )
                  .map((v) => (
                    <tr key={v.id}>
                      <td className="py-2 px-2 font-bold">{v.callsign}</td>
                      <td className="py-2 px-2">{v.state ?? v.region}</td>
                      <td className="py-2 px-2 font-mono-tabular uppercase">
                        {v.status}
                      </td>
                      <td className="py-2 px-2 font-mono-tabular">
                        {v.capacity}
                      </td>
                      <td className="py-2 px-2 font-mono-tabular text-xs">
                        {v.lat.toFixed(3)}, {v.lng.toFixed(3)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}

          {entityTab === "centers" && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-[var(--border)] font-display text-xs uppercase">
                  <th className="py-2 px-2">Relief Center</th>
                  <th className="py-2 px-2">State</th>
                  <th className="py-2 px-2">Region</th>
                  <th className="py-2 px-2">Affected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]/30">
                {centers
                  .filter(
                    (c) => stateFilter === "ALL" || c.state === stateFilter
                  )
                  .map((c) => (
                    <tr key={c.id}>
                      <td className="py-2 px-2 font-bold">{c.name}</td>
                      <td className="py-2 px-2">{c.state ?? c.region}</td>
                      <td className="py-2 px-2 uppercase text-xs">{c.region}</td>
                      <td className="py-2 px-2 font-mono-tabular">
                        {c.population_affected}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}

          {entityTab === "depots" && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-[var(--border)] font-display text-xs uppercase">
                  <th className="py-2 px-2">Depot</th>
                  <th className="py-2 px-2">State</th>
                  <th className="py-2 px-2">Coords</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]/30">
                {warehouses
                  .filter(
                    (w) => stateFilter === "ALL" || w.state === stateFilter
                  )
                  .map((w) => (
                    <tr key={w.id}>
                      <td className="py-2 px-2 font-bold">{w.name}</td>
                      <td className="py-2 px-2">{w.state ?? w.region}</td>
                      <td className="py-2 px-2 font-mono-tabular text-xs">
                        {w.lat.toFixed(3)}, {w.lng.toFixed(3)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}

          {entityTab === "hazards" && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-[var(--border)] font-display text-xs uppercase">
                  <th className="py-2 px-2">Type</th>
                  <th className="py-2 px-2">State / Region</th>
                  <th className="py-2 px-2">Severity</th>
                  <th className="py-2 px-2">Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]/30">
                {hazards.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 px-2 font-bold uppercase">{h.type}</td>
                    <td className="py-2 px-2">{h.state ?? h.region}</td>
                    <td className="py-2 px-2 font-mono-tabular">{h.severity}</td>
                    <td className="py-2 px-2">{h.active ? "YES" : "NO"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {entityTab === "deliveries" && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-[var(--border)] font-display text-xs uppercase">
                  <th className="py-2 px-2">Delivery ID</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 px-2">ETA (min)</th>
                  <th className="py-2 px-2">Candidates</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]/30">
                {deliveries.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2 px-2 font-mono-tabular">
                      {d.id.slice(0, 8)}
                    </td>
                    <td className="py-2 px-2 uppercase">{d.status}</td>
                    <td className="py-2 px-2 font-mono-tabular">
                      {Math.round(d.eta_min)}
                    </td>
                    <td className="py-2 px-2 font-mono-tabular">
                      {d.route_candidates?.length ?? 1}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
