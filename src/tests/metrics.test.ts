import { describe, it, expect, vi } from "vitest";
import {
  computeImpactKpis,
  computeSlaStatus,
  PERSONS_PER_KIT,
} from "@/lib/metrics";
import { createCycloneCone, getRouteHazardIntersection } from "@/lib/geo";
import { dispatchDelivery } from "@/agents/doot";

vi.mock("@/lib/supabase-server", () => ({
  getSupabaseServerClient: () => ({
    rpc: vi.fn().mockResolvedValue({ data: null, error: { message: "no rpc" } }),
    from: (table: string) => {
      if (table === "vehicles") {
        return {
          select: () =>
            Promise.resolve({
              data: [
                {
                  id: "v-busy",
                  callsign: "ASM-01",
                  region: "northeast",
                  lat: 26.15,
                  lng: 91.7,
                  status: "en_route",
                  capacity: 800,
                },
              ],
              error: null,
            }),
        };
      }
      return {
        insert: () => Promise.resolve({ error: null }),
        update: () => ({ eq: () => Promise.resolve({ error: null }) }),
      };
    },
  }),
}));

vi.mock("@/lib/logger", () => ({
  logger: {
    log: vi.fn().mockResolvedValue(undefined),
  },
}));

describe("Impact KPIs, SLA timers, Cyclone & Concurrency", () => {
  it("calculates Impact KPIs including people served estimate and avoided hazards", () => {
    const kpis = computeImpactKpis({
      requests: [
        {
          id: "r1",
          qty: 200,
          priority: 1,
          status: "delivered",
          created_at: "2026-12-10T10:00:00.000Z",
        },
        {
          id: "r2",
          qty: 100,
          priority: 2,
          status: "dispatched",
          created_at: "2026-12-10T10:05:00.000Z",
        },
      ],
      deliveries: [
        {
          id: "d1",
          request_id: "r1",
          status: "delivered",
          eta_min: 35,
          created_at: "2026-12-10T10:01:00.000Z",
          route_candidates: [{ status: "rejected" }, { status: "chosen" }],
        },
        {
          id: "d2",
          request_id: "r2",
          status: "en_route",
          eta_min: 45,
          created_at: "2026-12-10T10:07:00.000Z",
          route_candidates: [{ status: "chosen" }],
        },
      ],
    });

    expect(kpis.kitsDelivered).toBe(200);
    expect(kpis.peopleServedEst).toBe(200 * PERSONS_PER_KIT);
    expect(kpis.avgResponseTimeMin).toBe(1.5);
    expect(kpis.avgSimEtaMin).toBe(40);
    expect(kpis.hazardsAvoided).toBe(1);
    expect(kpis.reroutes).toBe(1);
  });

  it("computes SLA countdown and breached state under time compression", () => {
    const now = Date.parse("2026-12-10T10:10:00.000Z");
    const okSla = computeSlaStatus({
      priority: 1,
      createdAt: "2026-12-10T10:08:00.000Z", // 2 real min * 12 = 24 sim min < 60
      status: "dispatched",
      nowMs: now,
      simTimeCompression: 12,
    });
    expect(okSla.breached).toBe(false);
    expect(okSla.remainingSimMin).toBe(36);

    const breachedSla = computeSlaStatus({
      priority: 1,
      createdAt: "2026-12-10T10:00:00.000Z", // 10 real min * 12 = 120 sim min > 60
      status: "pending",
      nowMs: now,
      simTimeCompression: 12,
    });
    expect(breachedSla.breached).toBe(true);
    expect(breachedSla.remainingSimMin).toBe(0);
  });

  it("generates cyclone uncertainty cone and detects route intersection point", () => {
    const cone = createCycloneCone(
      [
        [86.5, 19.2],
        [85.8, 19.7],
      ],
      25
    );
    const hit = getRouteHazardIntersection(
      {
        type: "LineString",
        coordinates: [
          [85.82, 20.29],
          [85.83, 19.5],
        ],
      },
      [{ id: "cyc-1", geojson: cone, active: true }]
    );
    expect(hit).not.toBeNull();
    expect(hit?.hazardId).toBe("cyc-1");
  });

  it("queues requests cleanly instead of double-booking when no idle vehicle is available", async () => {
    const res = await dispatchDelivery({
      sessionId: "11111111-1111-4111-8111-111111111101",
      requestId: "req-busy",
      warehouseId: "wh-1",
      warehouseName: "Guwahati Central Depot",
      warehouseLat: 26.14,
      warehouseLng: 91.73,
      centerName: "Nalbari Flood Camp",
      centerLat: 26.44,
      centerLng: 91.44,
      item: "water_kits",
      qty: 200,
      route: {
        type: "LineString",
        coordinates: [
          [91.73, 26.14],
          [91.44, 26.44],
        ],
      },
      etaMin: 35,
    });

    expect(res.queued).toBe(true);
  });
});
