"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  OctagonAlert,
  ChevronDown,
  ChevronUp,
  ArrowDown,
} from "lucide-react";
import { AGENTS, AGENT_MAP } from "@/data/agents";
import type { AgentName } from "@/lib/schemas";

export interface AgentEventRow {
  id: string;
  agent: AgentName;
  level: "info" | "warn" | "critical";
  message: string;
  meta?: Record<string, unknown>;
  created_at: string;
}

interface BottomLogDockProps {
  events: AgentEventRow[];
  height: number;
  onHeightChange: (nextHeight: number) => void;
  fillParent?: boolean;
}

interface MissionGroup {
  key: string;
  header: string;
  items: AgentEventRow[];
}

export default function BottomLogDock({
  events,
  height,
  onHeightChange,
  fillParent = false,
}: BottomLogDockProps) {
  const [filterAgent, setFilterAgent] = useState<AgentName | "ALL">("ALL");
  const [expandedReasoning, setExpandedReasoning] = useState<
    Record<string, boolean>
  >({});
  const [userScrolledUp, setUserScrolledUp] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const filteredEvents = useMemo(() => {
    if (filterAgent === "ALL") return events;
    return events.filter((e) => e.agent === filterAgent);
  }, [events, filterAgent]);

  const groups: MissionGroup[] = useMemo(() => {
    const map = new Map<string, MissionGroup>();
    let missionCounter = 0;

    for (const ev of filteredEvents) {
      const reqId =
        typeof ev.meta?.requestId === "string" ? ev.meta.requestId : null;
      const missionLabel =
        typeof ev.meta?.missionLabel === "string"
          ? ev.meta.missionLabel
          : null;
      const key = reqId ?? "general";

      if (!map.has(key)) {
        let header = "REGIONAL TELEMETRY";
        if (reqId) {
          missionCounter += 1;
          const code = `M-${String(missionCounter).padStart(4, "0")}`;
          header = missionLabel
            ? `MISSION ${code} · ${missionLabel}`
            : `MISSION ${code} · ${reqId.slice(0, 8)}`;
        }
        map.set(key, { key, header, items: [] });
      } else if (missionLabel) {
        const existing = map.get(key)!;
        if (!existing.header.includes(missionLabel)) {
          const prefix = existing.header.split("·")[0].trim();
          existing.header = `${prefix} · ${missionLabel}`;
        }
      }
      map.get(key)!.items.push(ev);
    }

    return Array.from(map.values());
  }, [filteredEvents]);

  useEffect(() => {
    if (!userScrolledUp && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [events.length, userScrolledUp]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 36;
    setUserScrolledUp(!atBottom);
  };

  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    draggingRef.current = true;
    const startY = e.clientY;
    const startH = height;

    const onMove = (ev: PointerEvent) => {
      if (!draggingRef.current) return;
      const delta = startY - ev.clientY;
      onHeightChange(Math.max(110, Math.min(460, startH + delta)));
    };

    const onUp = () => {
      draggingRef.current = false;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <section
      aria-label="Agent Decision Log"
      className={`relative z-20 bg-[var(--panel)] border-t-2 border-[var(--border)] flex flex-col ${
        fillParent ? "h-full flex-1" : "shrink-0"
      }`}
      style={fillParent ? undefined : { height: `${height}px` }}
    >
      {/* Drag Handle */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize agent log panel"
        onPointerDown={startDrag}
        className="h-2 w-full bg-[var(--panel-raised)] border-b border-[var(--border)] cursor-ns-resize flex items-center justify-center"
      >
        <div className="w-12 h-0.5 bg-[var(--ink-muted)]" />
      </div>

      {/* Log Toolbar */}
      <div className="px-3 py-1.5 bg-[var(--panel-raised)] border-b-2 border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-display text-xs uppercase text-[var(--ink)]">
            05 SWARM LOG
          </span>
          <div className="flex items-center gap-1 flex-wrap" role="group" aria-label="Filter log by agent">
            <button
              type="button"
              onClick={() => setFilterAgent("ALL")}
              className={`px-2 py-0.5 text-[11px] font-display uppercase border-2 border-[var(--border)] rounded-[2px] cursor-pointer ${
                filterAgent === "ALL"
                  ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                  : "bg-[var(--panel)] text-[var(--ink)]"
              }`}
            >
              ALL
            </button>
            {AGENTS.map((ag) => {
              const selected = filterAgent === ag.name;
              return (
                <button
                  key={ag.name}
                  type="button"
                  onClick={() => setFilterAgent(ag.name)}
                  className="px-2 py-0.5 text-[11px] font-display uppercase border-2 rounded-[2px] cursor-pointer"
                  style={{
                    backgroundColor: selected ? ag.color : "var(--panel)",
                    color: selected ? ag.inkColor : "var(--ink)",
                    borderColor: "var(--border)",
                  }}
                >
                  {ag.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Keyboard-accessible resize controls */}
        <div className="flex items-center gap-1.5">
          {userScrolledUp && (
            <button
              type="button"
              onClick={() => {
                setUserScrolledUp(false);
                if (scrollRef.current) {
                  scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
                }
              }}
              className="px-2 py-0.5 text-[11px] btn-primary flex items-center gap-1"
            >
              <ArrowDown className="w-3 h-3" aria-hidden="true" />
              Jump to latest
            </button>
          )}
          <button
            type="button"
            aria-label="Increase log height"
            onClick={() => onHeightChange(Math.min(460, height + 60))}
            className="p-1 btn-secondary"
          >
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Decrease log height"
            onClick={() => onHeightChange(Math.max(110, height - 60))}
            className="p-1 btn-secondary"
          >
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable Mission-Grouped Feed */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        aria-live="polite"
        className="flex-1 overflow-y-auto px-3 py-2 space-y-3"
      >
        {groups.length === 0 ? (
          <div className="text-sm text-[var(--ink-muted)] py-2">
            Awaiting mission orders. Click &ldquo;RUN DEMO SCENARIO&rdquo; to
            start the swarm.
          </div>
        ) : (
          groups.map((group) => (
            <div
              key={group.key}
              className="border-2 border-[var(--border)] bg-[var(--panel-raised)] rounded-[2px]"
            >
              <div className="px-3 py-1.5 bg-[var(--header)] text-white font-mono-tabular text-xs font-bold uppercase tracking-wider">
                {group.header}
              </div>
              <div className="divide-y divide-[var(--border)]/30">
                {group.items.map((ev, idx) => {
                  const agentDef = AGENT_MAP[ev.agent];
                  const reasoning =
                    typeof ev.meta?.reasoning === "string"
                      ? ev.meta.reasoning
                      : null;
                  const isExpanded = Boolean(expandedReasoning[ev.id]);

                  return (
                    <div key={ev.id} className="px-3 py-2 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tabular text-xs text-[var(--ink-muted)]">
                          #{String(idx + 1).padStart(2, "0")}
                        </span>
                        <span
                          className="px-2 py-0.5 text-xs font-display uppercase border border-[#0B1220] rounded-[2px]"
                          style={{
                            backgroundColor: agentDef.color,
                            color: agentDef.inkColor,
                          }}
                        >
                          {ev.agent}
                        </span>
                        <span className="font-mono-tabular text-xs text-[var(--ink-muted)]">
                          {new Date(ev.created_at).toISOString().slice(11, 19)}Z
                        </span>

                        {ev.level === "warn" && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-display uppercase bg-[var(--warn)] text-[#0B1220] rounded-[2px]">
                            <AlertTriangle
                              className="w-3 h-3"
                              aria-hidden="true"
                            />
                            WARN
                          </span>
                        )}
                        {ev.level === "critical" && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-display uppercase bg-[var(--hazard)] text-[var(--hazard-ink)] rounded-[2px]">
                            <OctagonAlert
                              className="w-3 h-3"
                              aria-hidden="true"
                            />
                            CRITICAL
                          </span>
                        )}

                        <span className="text-[15px] font-medium text-[var(--ink)] flex-1 min-w-[200px]">
                          {ev.message}
                        </span>

                        {reasoning && (
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() =>
                              setExpandedReasoning((prev) => ({
                                ...prev,
                                [ev.id]: !prev[ev.id],
                              }))
                            }
                            className="px-2 py-0.5 text-[11px] btn-secondary"
                          >
                            {isExpanded ? "Hide Reasoning" : "Reasoning"}
                          </button>
                        )}
                      </div>

                      {reasoning && isExpanded && (
                        <div className="ml-8 p-2 bg-[var(--panel)] border-l-4 border-[var(--accent)] text-sm text-[var(--ink-muted)]">
                          {reasoning}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
