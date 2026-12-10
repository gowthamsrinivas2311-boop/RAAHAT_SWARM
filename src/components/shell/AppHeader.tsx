"use client";

import React, { useState } from "react";
import { Sun, Moon, Menu, RotateCcw, HelpCircle, Info } from "lucide-react";
import { AGENTS } from "@/data/agents";
import type { AgentName } from "@/lib/schemas";
import { PERSONS_PER_KIT, type ImpactKpis } from "@/lib/metrics";

interface AppHeaderProps {
  activeAgent: AgentName | null;
  busy: boolean;
  hazardsCount: number;
  enRouteCount: number;
  kpis: ImpactKpis;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onReplayIntro: () => void;
  onShowGuide: () => void;
  utcTime: string;
}

export default function AppHeader({
  activeAgent,
  busy,
  hazardsCount,
  enRouteCount,
  kpis,
  theme,
  onToggleTheme,
  onReplayIntro,
  onShowGuide,
  utcTime,
}: AppHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [openPopover, setOpenPopover] = useState<AgentName | null>(null);

  const metrics = [
    {
      id: "hazards",
      label: "HAZARDS",
      value: String(hazardsCount),
      color: hazardsCount > 0 ? "#FF6B6B" : "#FFFFFF",
    },
    {
      id: "en-route",
      label: "EN ROUTE",
      value: String(enRouteCount),
      color: enRouteCount > 0 ? "#35D07F" : "#FFFFFF",
    },
    {
      id: "kits",
      label: "KITS",
      value: String(kpis.kitsDelivered),
      color: "#FFFFFF",
    },
    {
      id: "served",
      label: "SERVED (EST.)",
      value: String(kpis.peopleServedEst),
      color: "#FFD23F",
      title: `Estimated at ${PERSONS_PER_KIT} persons per relief kit`,
    },
    {
      id: "avoided",
      label: "AVOIDED",
      value: String(kpis.hazardsAvoided),
      color: "#3DA5FF",
    },
    {
      id: "reroutes",
      label: "REROUTES",
      value: String(kpis.reroutes),
      color: "#B794F6",
    },
    {
      id: "eta",
      label: "AVG ETA",
      value: `${kpis.avgSimEtaMin}m`,
      color: "#FFFFFF",
    },
  ];

  return (
    <header
      className="relative z-30 bg-[var(--header)] text-[var(--header-ink)] border-b-2 border-[var(--border)] px-3 py-2 flex flex-wrap items-center justify-between gap-2"
      style={{ minHeight: "56px" }}
    >
      {/* Wordmark */}
      <div className="flex items-center gap-2 shrink-0">
        <span className="font-display-black text-base uppercase tracking-wider text-white">
          RAAHAT SWARM
        </span>
        <span className="font-devanagari text-base text-[#FF8A1F]">राहत</span>
      </div>

      {/* 5 Solid Agent Chips */}
      <div
        aria-label="Autonomous Agent Roster"
        className="hidden md:flex items-center gap-1 flex-wrap"
      >
        {AGENTS.map((ag) => {
          const isActive = busy && activeAgent === ag.name;
          const popoverOpen = openPopover === ag.name;
          return (
            <div key={ag.name} className="relative">
              <button
                type="button"
                aria-expanded={popoverOpen}
                onClick={() =>
                  setOpenPopover((prev) => (prev === ag.name ? null : ag.name))
                }
                className="text-left px-1.5 py-1 border-2 border-[#0B1220] rounded-[2px] flex flex-col leading-tight cursor-pointer"
                style={{
                  backgroundColor: ag.color,
                  color: ag.inkColor,
                }}
              >
                <div className="flex items-center gap-1">
                  <span className="font-display text-[11px] font-black uppercase">
                    {ag.name}
                  </span>
                  <span className="font-devanagari text-[11px]">
                    {ag.devanagari}
                  </span>
                  <span className="ml-0.5 inline-flex items-center gap-1 px-1 py-0.5 text-[9px] font-mono-tabular uppercase bg-[#0B1220] text-white rounded-[2px]">
                    <span
                      aria-hidden="true"
                      className="inline-block w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor: isActive ? "#35D07F" : "#A7B2C3",
                      }}
                    />
                    {isActive ? "ACTIVE" : "IDLE"}
                  </span>
                </div>
                <div className="hidden xl:block text-[10px] font-semibold leading-snug mt-0.5">
                  {ag.purpose}
                </div>
              </button>

              {popoverOpen && (
                <div
                  role="region"
                  aria-label={`${ag.name} details`}
                  className="absolute left-0 top-full mt-1 z-40 w-56 p-2.5 bg-[var(--panel)] text-[var(--ink)] border-2 border-[var(--border)] rounded-[2px] text-xs"
                >
                  <div className="font-display uppercase text-xs flex items-center justify-between">
                    <span>
                      {ag.name} ({ag.meaning})
                    </span>
                    <Info className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <div className="text-[var(--ink-muted)] mt-1">
                    {ag.role}: {ag.purpose}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Right Controls: Live Impact KPI Strip + Theme Toggle + UTC + Menu */}
      <div className="flex items-center gap-2 shrink-0 flex-wrap">
        <div
          aria-label="Live Impact KPIs"
          className="hidden sm:flex items-center gap-2.5 px-2.5 py-1 bg-[#14213D] border border-[#2B3646] rounded-[2px]"
        >
          {metrics.map((m) => (
            <div
              key={m.id}
              title={m.title}
              className="flex flex-col leading-none items-center"
            >
              <span className="font-display text-[9px] uppercase text-[#CBD5E1]">
                {m.label}
              </span>
              <span
                className="font-mono-tabular text-sm font-bold transition-all motion-reduce:transition-none"
                style={{ color: m.color }}
              >
                {m.value}
              </span>
            </div>
          ))}
        </div>

        <span className="hidden 2xl:inline font-mono-tabular text-xs text-[#E2E8F0]">
          {utcTime}
        </span>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === "light" ? "Dark" : "Light"} theme`}
          className="px-2 py-1.5 bg-[#1E293B] text-white border-2 border-[#475569] rounded-[2px] font-display text-[11px] uppercase flex items-center gap-1 cursor-pointer hover:bg-[#334155]"
        >
          {theme === "light" ? (
            <Moon className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Sun className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>{theme === "light" ? "Dark" : "Light"}</span>
        </button>

        <div className="relative">
          <button
            type="button"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            onClick={() => setMenuOpen((o) => !o)}
            className="px-2 py-1.5 bg-[#FF8A1F] text-[#0B1220] border-2 border-[#0B1220] rounded-[2px] font-display text-[11px] uppercase flex items-center gap-1 cursor-pointer"
          >
            <Menu className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Menu</span>
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full mt-1 z-50 w-48 bg-[var(--panel)] text-[var(--ink)] border-2 border-[var(--border)] rounded-[2px] p-1 flex flex-col gap-1"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onShowGuide();
                }}
                className="w-full text-left px-2.5 py-2 text-xs font-display uppercase flex items-center gap-2 hover:bg-[var(--panel-raised)] cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" aria-hidden="true" />
                How to use
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onReplayIntro();
                }}
                className="w-full text-left px-2.5 py-2 text-xs font-display uppercase flex items-center gap-2 hover:bg-[var(--panel-raised)] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Replay intro
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
