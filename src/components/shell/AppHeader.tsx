"use client";

import React, { useState } from "react";
import {
  Sun,
  Moon,
  Menu,
  RotateCcw,
  HelpCircle,
  Info,
  Activity,
} from "lucide-react";
import { AGENTS } from "@/data/agents";
import type { AgentName } from "@/lib/schemas";

interface AppHeaderProps {
  activeAgent: AgentName | null;
  busy: boolean;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onReplayIntro: () => void;
  onShowGuide: () => void;
  onOpenSystemCheck: () => void;
  utcTime: string;
}

export default function AppHeader({
  activeAgent,
  busy,
  theme,
  onToggleTheme,
  onReplayIntro,
  onShowGuide,
  onOpenSystemCheck,
  utcTime,
}: AppHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [openPopover, setOpenPopover] = useState<AgentName | null>(null);

  return (
    <header className="relative z-30 h-16 shrink-0 bg-[var(--header)] text-[var(--header-ink)] border-b-2 border-[var(--border)] px-3 flex items-center justify-between gap-2">
      {/* Left: Wordmark */}
      <div className="flex items-center gap-2 shrink-0">
        <span className="font-display-black text-base sm:text-lg uppercase tracking-wider text-white">
          RAAHAT SWARM
        </span>
        <span className="font-devanagari text-base text-[#FF8A1F]">राहत</span>
      </div>

      {/* Center: 5 Solid Agent Chips */}
      <div
        aria-label="Autonomous Agent Roster"
        className="hidden md:flex items-center gap-1.5"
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
                className="text-left px-2 py-1 border border-[#0B1220] rounded-[2px] flex flex-col leading-tight cursor-pointer"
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
                <div className="hidden 2xl:block text-[10px] font-semibold leading-snug mt-0.5">
                  {ag.purpose}
                </div>
              </button>

              {popoverOpen && (
                <div
                  role="region"
                  aria-label={`${ag.name} details`}
                  className="absolute left-0 top-full mt-1 z-40 w-56 p-2.5 bg-[var(--panel)] text-[var(--ink)] border border-[var(--border)] rounded-[2px] text-xs"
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

      {/* Right: UTC Clock + Theme Toggle + Menu */}
      <div className="flex items-center gap-2 shrink-0">
        <span className="hidden sm:inline font-mono-tabular text-xs text-[#E2E8F0]">
          {utcTime}
        </span>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === "light" ? "Dark" : "Light"} theme`}
          className="h-10 px-2.5 bg-[#1E293B] text-white border border-[#475569] rounded-[2px] font-display text-[11px] uppercase flex items-center gap-1.5 cursor-pointer hover:bg-[#334155]"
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
            className="h-10 px-3 bg-[#FF8A1F] text-[#0B1220] border border-[#0B1220] rounded-[2px] font-display text-[11px] uppercase flex items-center gap-1 cursor-pointer"
          >
            <Menu className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Menu</span>
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full mt-1 z-50 w-48 bg-[var(--panel)] text-[var(--ink)] border border-[var(--border)] rounded-[2px] p-1 flex flex-col gap-1"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenSystemCheck();
                }}
                className="w-full text-left px-2.5 py-2 text-xs font-display uppercase flex items-center gap-2 hover:bg-[var(--panel-raised)] cursor-pointer"
              >
                <Activity className="w-4 h-4" aria-hidden="true" />
                System check
              </button>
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
