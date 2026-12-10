import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AGENTS } from "@/data/agents";
import IntroSequence from "@/components/intro/IntroSequence";
import BottomLogDock from "@/components/shell/BottomLogDock";

describe("UI Overhaul Part 1", () => {
  it("defines all 5 agents in canonical order", () => {
    expect(AGENTS.map((a) => a.name)).toEqual([
      "DRISHTI",
      "BHANDAR",
      "MARG",
      "DOOT",
      "SARATHI",
    ]);
    for (const ag of AGENTS) {
      expect(ag.devanagari.length).toBeGreaterThan(0);
      expect(ag.purpose.length).toBeGreaterThan(0);
      expect(ag.color).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });

  it("renders Brand Screen and advances to non-skippable agent sequence on CONTINUE", () => {
    const onComplete = vi.fn();
    render(<IntroSequence open={true} onComplete={onComplete} />);

    expect(screen.getByText("RAAHAT SWARM")).toBeTruthy();
    expect(screen.getByText("राहत")).toBeTruthy();
    const btn = screen.getByRole("button", { name: /continue/i });
    fireEvent.click(btn);

    // First agent card: DRISHTI, non-skippable (no skip button)
    expect(screen.getByText("DRISHTI")).toBeTruthy();
    expect(screen.getByText("दृष्टि")).toBeTruthy();
    expect(screen.getByText("1 / 5")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /skip/i })).toBeNull();
  });

  it("groups agent log by mission and toggles expandable reasoning", () => {
    render(
      <BottomLogDock
        height={220}
        onHeightChange={() => {}}
        events={[
          {
            id: "e1",
            agent: "SARATHI",
            level: "info",
            message: "Coordinating 200 water_kits for Nalbari Flood Camp.",
            meta: {
              requestId: "req-1234",
              missionLabel: "200 water_kits → Nalbari Flood Camp",
              reasoning: "Selected local Assam depot for fastest dispatch.",
            },
            created_at: "2026-12-10T08:00:00.000Z",
          },
        ]}
      />
    );

    expect(
      screen.getByText("MISSION M-0001 · 200 water_kits → Nalbari Flood Camp")
    ).toBeTruthy();
    const reasonBtn = screen.getByRole("button", { name: "Reasoning" });
    fireEvent.click(reasonBtn);
    expect(
      screen.getByText("Selected local Assam depot for fastest dispatch.")
    ).toBeTruthy();
  });
});
