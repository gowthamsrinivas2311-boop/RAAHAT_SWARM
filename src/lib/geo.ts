import * as turf from "@turf/turf";
import type { Feature, LineString, Polygon } from "geojson";

export function createHazardPolygon(
  lat: number,
  lng: number,
  radiusKm: number
): Polygon {
  const circle = turf.circle([lng, lat], radiusKm, {
    steps: 24,
    units: "kilometers",
  });
  return circle.geometry;
}

export function routeIntersectsHazards(
  route: LineString,
  hazards: Array<{ geojson: Polygon; active?: boolean }>
): boolean {
  const routeFeature: Feature<LineString> = turf.lineString(route.coordinates);
  for (const h of hazards) {
    if (h.active === false) continue;
    const polyFeature: Feature<Polygon> = turf.polygon(h.geojson.coordinates);
    if (turf.booleanIntersects(routeFeature, polyFeature)) {
      return true;
    }
  }
  return false;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  return turf.distance([lng1, lat1], [lng2, lat2], { units: "kilometers" });
}

export interface VehicleCandidate {
  id: string;
  callsign: string;
  lat: number;
  lng: number;
  status: string;
  capacity: number;
  region: string;
}

export function findNearestVehicle(
  vehicles: VehicleCandidate[],
  targetLat: number,
  targetLng: number,
  minCapacity: number
): { vehicle: VehicleCandidate; distanceKm: number } | null {
  const eligible = vehicles.filter(
    (v) => v.status === "idle" && v.capacity >= minCapacity
  );
  if (eligible.length === 0) return null;

  let best = eligible[0];
  let bestDist = haversineDistanceKm(
    best.lat,
    best.lng,
    targetLat,
    targetLng
  );

  for (let i = 1; i < eligible.length; i++) {
    const v = eligible[i];
    const d = haversineDistanceKm(v.lat, v.lng, targetLat, targetLng);
    if (d < bestDist) {
      best = v;
      bestDist = d;
    }
  }
  return { vehicle: best, distanceKm: bestDist };
}

export function advanceAlongRoute(
  route: LineString,
  progress: number
): { lat: number; lng: number } {
  const clamped = Math.max(0, Math.min(1, progress));
  const line = turf.lineString(route.coordinates);
  const totalKm = turf.length(line, { units: "kilometers" });
  const pt = turf.along(line, totalKm * clamped, { units: "kilometers" });
  const [lng, lat] = pt.geometry.coordinates;
  return { lat, lng };
}
