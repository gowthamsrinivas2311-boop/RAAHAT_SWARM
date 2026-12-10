"use client";

import React, { useEffect, useRef, useState } from "react";
import { AGENTS } from "@/data/agents";

interface IntroSequenceProps {
  open: boolean;
  onComplete: () => void;
}

const STEP_DURATION_MS = 2400;

export default function IntroSequence({
  open,
  onComplete,
}: IntroSequenceProps) {
  const [stage, setStage] = useState<"brand" | "agents">("brand");
  const [agentIndex, setAgentIndex] = useState(0);
  const continueRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (open) {
      setStage("brand");
      setAgentIndex(0);
      const t = setTimeout(() => {
        continueRef.current?.focus();
      }, 20);
      return () => clearTimeout(t);
    }
  }, [open]);

  useEffect(() => {
    if (!open || stage !== "agents") return;

    const timer = setTimeout(() => {
      if (agentIndex < AGENTS.length - 1) {
        setAgentIndex((idx) => idx + 1);
      } else {
        onComplete();
      }
    }, STEP_DURATION_MS);

    return () => clearTimeout(timer);
  }, [open, stage, agentIndex, onComplete]);

  if (!open) return null;

  const activeAgent = AGENTS[agentIndex];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        stage === "brand"
          ? "Raahat Swarm Introduction"
          : `Introducing ${activeAgent.name}`
      }
      className="fixed inset-0 z-50 bg-[#0A0E14] text-[#F2F5F9] flex flex-col items-center justify-center overflow-hidden select-none"
      onKeyDown={(e) => {
        // Non-skippable during agent cards; prevent Escape/Enter/Space from advancing
        if (stage === "agents") {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      {/* Subtle static outline of India (thick line, low opacity) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 440"
        className="pointer-events-none absolute inset-0 m-auto w-[min(80vw,540px)] h-[min(80vh,580px)] opacity-15"
        fill="none"
        stroke="#F2F5F9"
        strokeWidth="3.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M168 24 L208 42 L222 70 L205 92 L242 126 L296 142 L344 128 L378 144 L362 178 L334 196 L326 172 L292 174 L268 205 L242 238 L224 274 L198 314 L180 368 L162 414 L144 378 L128 324 L112 278 L78 244 L54 218 L86 196 L72 162 L98 134 L126 106 L142 66 Z" />
      </svg>

      {stage === "brand" ? (
        <div className="relative z-10 max-w-3xl mx-auto px-6 text-center flex flex-col items-center gap-6 intro-fade">
          <div className="flex flex-col items-center gap-2">
            <span className="font-devanagari text-4xl sm:text-5xl text-[#FF8A1F]">
              राहत
            </span>
            <h1 className="font-display-black uppercase text-4xl sm:text-6xl tracking-wider text-[#F2F5F9]">
              RAAHAT SWARM
            </h1>
          </div>

          <p className="text-lg sm:text-xl font-semibold text-[#F2F5F9] max-w-2xl">
            &ldquo;A swarm of AI agents that gets relief where it&apos;s needed,
            by the safest route.&rdquo;
          </p>

          <p className="text-sm sm:text-base text-[#A7B2C3] max-w-xl">
            Five specialised agents monitor weather, track supplies, plot safe
            routes and dispatch relief across India, autonomously.
          </p>

          <button
            ref={continueRef}
            type="button"
            autoFocus
            onClick={() => {
              setStage("agents");
              setAgentIndex(0);
            }}
            className="mt-2 px-8 py-3.5 text-base bg-[#FF8A1F] text-[#0B1220] border-2 border-[#F2F5F9] rounded-[2px] font-display uppercase tracking-wider cursor-pointer hover:brightness-105 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#FF8A1F] focus-visible:outline-offset-4"
          >
            CONTINUE
          </button>
        </div>
      ) : (
        <div
          key={activeAgent.name}
          aria-live="polite"
          className="relative z-10 w-full h-full flex flex-col items-center justify-center px-6 text-center intro-fade"
          style={{
            backgroundColor: activeAgent.tintBg,
          }}
        >
          <div className="max-w-2xl mx-auto flex flex-col items-center gap-4">
            <div
              className="px-3 py-1 text-xs font-mono-tabular uppercase tracking-widest border-2"
              style={{
                backgroundColor: activeAgent.color,
                color: activeAgent.inkColor,
                borderColor: "#0B1220",
              }}
            >
              {activeAgent.role} · {activeAgent.meaning}
            </div>

            <div
              className="font-devanagari text-6xl sm:text-8xl leading-none"
              style={{ color: activeAgent.color }}
            >
              {activeAgent.devanagari}
            </div>

            <h2 className="font-display-black uppercase text-4xl sm:text-6xl tracking-wider text-[#F2F5F9]">
              {activeAgent.name}
            </h2>

            <p className="text-lg sm:text-2xl font-semibold text-[#F2F5F9] max-w-xl">
              {activeAgent.purpose}
            </p>

            {/* 5-segment progress indicator */}
            <div className="mt-6 flex flex-col items-center gap-2 w-full max-w-xs">
              <div className="font-mono-tabular text-xs text-[#A7B2C3]">
                {agentIndex + 1} / {AGENTS.length}
              </div>
              <div className="grid grid-cols-5 gap-2 w-full">
                {AGENTS.map((ag, idx) => (
                  <div
                    key={ag.name}
                    className="h-2 border border-[#2B3646]"
                    style={{
                      backgroundColor:
                        idx <= agentIndex ? activeAgent.color : "#11161E",
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
