import { describe, it, expect, vi, beforeEach } from "vitest";
import { z } from "zod";
import { callGroqWithFallback } from "@/lib/groq";
import { orchestrateReliefRequest } from "@/agents/sarathi";
import * as drishti from "@/agents/drishti";
import * as bhandar from "@/agents/bhandar";
import * as marg from "@/agents/marg";
import * as doot from "@/agents/doot";

vi.mock("@/lib/supabase-server", () => ({
  getSupabaseServerClient: () => ({
    from: () => ({
      update: () => ({ eq: () => Promise.resolve({ error: null }) }),
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: {
                id: "22222222-2222-4222-8222-222222222201",
                name: "Nalbari Flood Camp",
                region: "assam",
                lat: 26.4457,
                lng: 91.4414,
              },
              error: null,
            }),
        }),
      }),
      insert: () => Promise.resolve({ error: null }),
    }),
  }),
}));

vi.mock("@/lib/logger", () => ({
  logger: {
    log: vi.fn().mockResolvedValue(undefined),
  },
}));

describe("SARATHI orchestration", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(drishti, "refreshWeatherHazards").mockResolvedValue({
      refreshed: false,
      hazardsCreated: 0,
      summary: "Clear",
    });
  });

  it("dispatches successfully on the primary warehouse", async () => {
    vi.spyOn(bhandar, "findCandidateWarehouses").mockResolvedValue([
      {
        warehouseId: "wh-1",
        name: "Guwahati Central Depot",
        state: "Assam",
        region: "assam",
        lat: 26.1445,
        lng: 91.7362,
        availableQty: 1000,
        distanceKm: 45,
        interRegion: false,
        reason: "Local depot",
      },
    ]);
    vi.spyOn(marg, "findSafeRoute").mockResolvedValue({
      route: {
        type: "LineString",
        coordinates: [
          [91.73, 26.14],
          [91.44, 26.44],
        ],
      },
      durationMin: 40,
      distanceKm: 45,
      usedFallbackCache: false,
      candidates: [],
      reasoningSummary: "Route A chosen",
    });
    vi.spyOn(doot, "dispatchDelivery").mockResolvedValue({
      deliveryId: "del-1",
      vehicleId: "veh-1",
      callsign: "ASM-01",
      notificationStatus: "preview_only",
    });

    const res = await orchestrateReliefRequest({
      sessionId: "11111111-1111-4111-8111-111111111101",
      requestId: "req-1",
      centerId: "22222222-2222-4222-8222-222222222201",
      item: "water_kits",
      qty: 200,
    });

    expect(res.status).toBe("dispatched");
    expect(res.callsign).toBe("ASM-01");
  });

  it("falls back to the second warehouse when the first route is blocked", async () => {
    vi.spyOn(bhandar, "findCandidateWarehouses").mockResolvedValue([
      {
        warehouseId: "wh-1",
        name: "Guwahati Central Depot",
        state: "Assam",
        region: "assam",
        lat: 26.1445,
        lng: 91.7362,
        availableQty: 1000,
        distanceKm: 45,
        interRegion: false,
        reason: "Local depot",
      },
      {
        warehouseId: "wh-2",
        name: "Chennai Red Hills Depot",
        state: "Tamil Nadu",
        region: "tamil_nadu",
        lat: 13.1912,
        lng: 80.1844,
        availableQty: 1500,
        distanceKm: 1800,
        interRegion: true,
        reason: "Inter-region backup",
      },
    ]);

    const margSpy = vi
      .spyOn(marg, "findSafeRoute")
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        route: {
          type: "LineString",
          coordinates: [
            [80.18, 13.19],
            [91.44, 26.44],
          ],
        },
        durationMin: 1200,
        distanceKm: 1800,
        usedFallbackCache: false,
        candidates: [],
        reasoningSummary: "Route B chosen",
      });

    vi.spyOn(doot, "dispatchDelivery").mockResolvedValue({
      deliveryId: "del-2",
      vehicleId: "veh-5",
      callsign: "TN-01",
      notificationStatus: "preview_only",
    });

    const res = await orchestrateReliefRequest({
      sessionId: "11111111-1111-4111-8111-111111111101",
      requestId: "req-2",
      centerId: "22222222-2222-4222-8222-222222222201",
      item: "water_kits",
      qty: 200,
    });

    expect(margSpy).toHaveBeenCalledTimes(2);
    expect(res.status).toBe("dispatched");
    expect(res.callsign).toBe("TN-01");
  });

  it("escalates when all routes are blocked by hazards", async () => {
    vi.spyOn(bhandar, "findCandidateWarehouses").mockResolvedValue([
      {
        warehouseId: "wh-1",
        name: "Guwahati Central Depot",
        state: "Assam",
        region: "assam",
        lat: 26.1445,
        lng: 91.7362,
        availableQty: 1000,
        distanceKm: 45,
        interRegion: false,
        reason: "Local depot",
      },
    ]);
    vi.spyOn(marg, "findSafeRoute").mockResolvedValue(null);

    const res = await orchestrateReliefRequest({
      sessionId: "11111111-1111-4111-8111-111111111101",
      requestId: "req-3",
      centerId: "22222222-2222-4222-8222-222222222201",
      item: "water_kits",
      qty: 200,
    });

    expect(res.status).toBe("escalated");
  });

  it("falls back to deterministic output when Groq is unavailable", async () => {
    const res = await callGroqWithFallback({
      systemPrompt: "Return JSON",
      userPrompt: "Test",
      schema: z.object({ ok: z.boolean() }),
      deterministicFallback: () => ({ ok: true }),
    });
    expect(res.data.ok).toBe(true);
    expect(res.usedFallback).toBe(true);
  });
});
