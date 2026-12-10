import { describe, it, expect } from "vitest";
import type { LineString } from "geojson";
import {
  createHazardPolygon,
  routeIntersectsHazards,
  findNearestVehicle,
  advanceAlongRoute,
} from "@/lib/geo";

describe("geo helpers", () => {
  it("detects when a route intersects an active hazard polygon", () => {
    const hazard = createHazardPolygon(26.25, 91.6, 5);
    const route: LineString = {
      type: "LineString",
      coordinates: [
        [91.73, 26.14],
        [91.6, 26.25],
        [91.44, 26.44],
      ],
    };
    expect(routeIntersectsHazards(route, [{ geojson: hazard, active: true }])).toBe(
      true
    );
    expect(
      routeIntersectsHazards(route, [{ geojson: hazard, active: false }])
    ).toBe(false);
  });

  it("finds the nearest idle vehicle with sufficient capacity", () => {
    const vehicles = [
      {
        id: "v1",
        callsign: "ASM-01",
        lat: 26.15,
        lng: 91.7,
        status: "en_route",
        capacity: 1000,
        region: "assam",
      },
      {
        id: "v2",
        callsign: "ASM-02",
        lat: 26.2,
        lng: 91.75,
        status: "idle",
        capacity: 500,
        region: "assam",
      },
      {
        id: "v3",
        callsign: "KER-01",
        lat: 9.93,
        lng: 76.26,
        status: "idle",
        capacity: 800,
        region: "kerala",
      },
    ];
    const nearest = findNearestVehicle(vehicles, 26.14, 91.73, 200);
    expect(nearest?.vehicle.callsign).toBe("ASM-02");
  });

  it("advances a vehicle along a route", () => {
    const route: LineString = {
      type: "LineString",
      coordinates: [
        [91.7, 26.15],
        [91.5, 26.35],
      ],
    };
    const mid = advanceAlongRoute(route, 0.5);
    expect(mid.lat).toBeGreaterThan(26.15);
    expect(mid.lat).toBeLessThan(26.35);
  });
});
