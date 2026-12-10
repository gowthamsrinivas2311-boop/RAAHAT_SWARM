"use client";

import React, { useEffect, useState, useCallback } from "react";
import { QRCodeSVG } from "qrcode.react";
import { CheckCircle2, Unlink, Send } from "lucide-react";

interface TelegramCardProps {
  sessionId: string;
}

export default function TelegramCard({ sessionId }: TelegramCardProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);

  const refreshStatus = useCallback(async () => {
    if (!sessionId) return;
    try {
      const res = await fetch(`/api/telegram/link?sessionId=${sessionId}`);
      if (res.ok) {
        const data = await res.json();
        setConnected(Boolean(data.connected));
        if (data.url) setUrl(data.url);
      }
    } catch {
      // non-fatal
    }
  }, [sessionId]);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  const handleOpenTelegram = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    try {
      let targetUrl = url;
      if (!targetUrl) {
        const res = await fetch("/api/telegram/link", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId }),
        });
        if (res.ok) {
          const data = await res.json();
          targetUrl = data.url;
          setUrl(data.url);
        }
      }
      if (targetUrl) {
        window.open(targetUrl, "_blank", "noopener,noreferrer");
      }
    } finally {
      setLoading(false);
    }
  }, [sessionId, url]);

  const handleDisconnect = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    try {
      await fetch("/api/telegram/link", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      setConnected(false);
      setUrl(null);
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  return (
    <section aria-labelledby="tg-section-heading" className="space-y-3">
      <h2 id="tg-section-heading" className="section-header-rule">
        02 TELEGRAM
      </h2>

      <div className="p-3 bg-[var(--panel-raised)] border-2 border-[var(--border)] rounded-[2px] space-y-3">
        <p className="text-sm text-[var(--ink-muted)]">
          Receive live dispatch orders, drop coordinates, and field action
          buttons on your phone.
        </p>

        {/* Status line with icon + text */}
        <div className="flex items-center justify-between text-xs font-mono-tabular">
          <div className="flex items-center gap-1.5">
            {connected ? (
              <CheckCircle2
                className="w-4 h-4 text-[var(--ok)]"
                aria-hidden="true"
              />
            ) : (
              <Unlink
                className="w-4 h-4 text-[var(--ink-muted)]"
                aria-hidden="true"
              />
            )}
            <span
              className="font-bold"
              style={{
                color: connected ? "var(--ok)" : "var(--ink)",
              }}
            >
              {connected ? "Connected" : "Not connected"}
            </span>
          </div>

          <button
            type="button"
            onClick={refreshStatus}
            className="text-xs underline text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            Refresh
          </button>
        </div>

        {/* QR code for desktop scan */}
        {url && (
          <div className="flex flex-col items-center gap-2 p-2.5 bg-white border-2 border-[var(--border)] rounded-[2px]">
            <QRCodeSVG
              value={url}
              size={128}
              level="M"
              bgColor="#FFFFFF"
              fgColor="#0F172A"
              title="Scan to connect Raahat Swarm Telegram Bot"
            />
            <span className="text-[11px] font-mono-tabular text-[#0F172A]">
              Scan with phone camera
            </span>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={handleOpenTelegram}
            disabled={loading}
            className="btn-secondary w-full py-2 px-3 text-xs flex items-center justify-center gap-2"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{loading ? "Preparing..." : "OPEN IN TELEGRAM"}</span>
          </button>

          {(connected || url) && (
            <button
              type="button"
              onClick={handleDisconnect}
              disabled={loading}
              className="btn-hazard w-full py-1.5 px-3 text-xs"
            >
              Disconnect
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
