"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, Layers } from "lucide-react";

export default function MapLegend() {
  const [open, setOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 640 : true
  );

  return (
    <aside
      aria-label="Map Legend"
      className="bg-[var(--panel)] text-[var(--ink)] border-2 border-[var(--border)] rounded-[2px] w-60 text-xs"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="w-full px-2.5 py-1.5 bg-[var(--panel-raised)] border-b border-[var(--border)] flex items-center justify-between font-display uppercase text-[11px] cursor-pointer"
      >
        <span className="flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5" aria-hidden="true" />
          MAP LEGEND
        </span>
        {open ? (
          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
        ) : (
          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="p-2.5 space-y-2">
          {/* Entity Shapes */}
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block w-3.5 h-3.5 bg-[#FF8A1F] border-2 border-[#0B1220]"
              />
              <span>Depot (Square)</span>
            </div>
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block w-3.5 h-3.5 rounded-full bg-[#FFD23F] border-2 border-[#0B1220]"
              />
              <span>Relief Center (Circle)</span>
            </div>
            <div className="flex items-center gap-2">
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <polygon
                  points="7,1 12,13 7,10 2,13"
                  fill="#35D07F"
                  stroke="#0B1220"
                  strokeWidth="1.5"
                />
              </svg>
              <span>Vehicle (Idle / En Route)</span>
            </div>
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#0F1B33] text-white text-[9px] font-mono-tabular border border-white"
              >
                5
              </span>
              <span>Cluster (Zoom to expand)</span>
            </div>
          </div>

          {/* Hazards */}
          <div className="border-t border-[var(--border)]/40 pt-1.5 space-y-1">
            <div className="flex items-center gap-2">
              <svg width="16" height="14" viewBox="0 0 16 14" aria-hidden="true">
                <rect
                  x="1"
                  y="1"
                  width="14"
                  height="12"
                  fill="rgba(214,40,40,0.22)"
                  stroke="#D62828"
                  strokeWidth="2"
                />
                <line x1="1" y1="13" x2="15" y2="1" stroke="#D62828" strokeWidth="1.5" />
              </svg>
              <span>Flood Zone (Diagonal hatch)</span>
            </div>
            <div className="flex items-center gap-2">
              <svg width="16" height="14" viewBox="0 0 16 14" aria-hidden="true">
                <rect
                  x="1"
                  y="1"
                  width="14"
                  height="12"
                  fill="rgba(214,40,40,0.18)"
                  stroke="#D62828"
                  strokeWidth="2"
                />
                <line x1="1" y1="13" x2="15" y2="1" stroke="#D62828" strokeWidth="1.2" />
                <line x1="1" y1="1" x2="15" y2="13" stroke="#D62828" strokeWidth="1.2" />
              </svg>
              <span>Cyclone Cone (Cross-hatch)</span>
            </div>
          </div>

          {/* Routes */}
          <div className="border-t border-[var(--border)]/40 pt-1.5 space-y-1">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block w-5 h-1 bg-[var(--route)] border border-[var(--border)]"
              />
              <span>Chosen Safe Route</span>
            </div>
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block w-5 border-t-2 border-dashed border-[var(--hazard)]"
              />
              <span>Rejected Route + X Hit</span>
            </div>
          </div>

          {/* Rain Risk */}
          <div className="border-t border-[var(--border)]/40 pt-1.5 space-y-1">
            <div className="font-display text-[10px] uppercase text-[var(--ink-muted)]">
              Rain risk: Low to Severe
            </div>
            <div className="grid grid-cols-4 h-2.5 border border-[var(--border)]">
              <div style={{ backgroundColor: "rgba(53, 208, 127, 0.55)" }} />
              <div style={{ backgroundColor: "rgba(255, 210, 63, 0.65)" }} />
              <div style={{ backgroundColor: "rgba(255, 138, 31, 0.75)" }} />
              <div style={{ backgroundColor: "rgba(214, 40, 40, 0.85)" }} />
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
