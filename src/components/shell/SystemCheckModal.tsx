"use client";

import React, { useEffect, useState, useCallback } from "react";
import { CheckCircle2, XCircle, Copy, X, Activity } from "lucide-react";

interface HealthReport {
  env: boolean;
  database: boolean;
  tablesAndColumns: boolean;
  realtime: boolean;
  gemini: boolean;
  openMeteo: boolean;
  osrm: boolean;
}

interface SystemCheckModalProps {
  open: boolean;
  onClose: () => void;
}

export default function SystemCheckModal({
  open,
  onClose,
}: SystemCheckModalProps) {
  const [report, setReport] = useState<HealthReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const runCheck = useCallback(async () => {
    setLoading(true);
    setCopied(false);
    try {
      const res = await fetch("/api/health");
      if (res.ok) {
        setReport((await res.json()) as HealthReport);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) runCheck();
  }, [open, runCheck]);

  if (!open) return null;

  const items: Array<{ key: keyof HealthReport; label: string }> = [
    { key: "env", label: "Environment variables present" },
    { key: "database", label: "Supabase database reachable" },
    { key: "tablesAndColumns", label: "Part 2 tables & columns applied" },
    { key: "realtime", label: "Realtime configuration" },
    { key: "gemini", label: "Gemini API key present" },
    { key: "openMeteo", label: "Open-Meteo weather API reachable" },
    { key: "osrm", label: "OSRM routing API reachable" },
  ];

  const handleCopy = () => {
    if (!report) return;
    const text = items
      .map((i) => `${report[i.key] ? "PASS" : "FAIL"}: ${i.label}`)
      .join("\n");
    navigator.clipboard.writeText(text);
    setCopied(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="System Health Check"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-[var(--panel)] text-[var(--ink)] border-2 border-[var(--border)] rounded-[2px] overflow-hidden">
        <div className="px-4 py-3 bg-[var(--header)] text-white border-b border-[var(--border)] flex items-center justify-between">
          <div className="flex items-center gap-2 font-display uppercase text-sm">
            <Activity className="w-4 h-4 text-[#FF8A1F]" aria-hidden="true" />
            <span>System Check</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close system check"
            className="p-1 bg-[#FF8A1F] text-[#0B1220] rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {loading || !report ? (
            <div className="text-sm font-mono-tabular text-[var(--ink-muted)]">
              Running diagnostics...
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((item) => {
                const ok = report[item.key];
                return (
                  <div
                    key={item.key}
                    className="flex items-center justify-between p-2 bg-[var(--panel-raised)] border border-[var(--border)] rounded-[2px] text-xs"
                  >
                    <span className="font-medium">{item.label}</span>
                    <span
                      className="inline-flex items-center gap-1 font-display uppercase"
                      style={{ color: ok ? "var(--ok)" : "var(--hazard)" }}
                    >
                      {ok ? (
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-4 h-4" aria-hidden="true" />
                      )}
                      {ok ? "PASS" : "FAIL"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={runCheck}
              disabled={loading}
              className="btn-secondary h-10 px-3 text-xs"
            >
              Re-run
            </button>
            <button
              type="button"
              onClick={handleCopy}
              disabled={!report}
              className="btn-primary h-10 px-3 text-xs flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{copied ? "Copied!" : "Copy report"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
