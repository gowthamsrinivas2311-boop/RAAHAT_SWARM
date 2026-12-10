import type { LineString, Polygon } from "geojson";
import { routeIntersectsHazards } from "@/lib/geo";
import { logger } from "@/lib/logger";
import type { Region } from "@/lib/schemas";
import { getSupabaseServerClient } from "@/lib/supabase-server";

export interface SafeRouteResult {
  route: LineString;
  durationMin: number;
  distanceKm: number;
  usedFallbackCache: boolean;
}

const osrmCache = new Map<
  string,
  Array<{ geometry: LineString; duration: number; distance: number }>
>();

// Precomputed fallback routes for each region's demo scenario
const DEMO_FALLBACK_ROUTES: Record<Region, LineString> = {
  assam: {
    type: "LineString",
    coordinates: [
      [91.705, 26.158],
      [91.7362, 26.1445],
      [91.62, 26.28],
      [91.51, 26.37],
      [91.4414, 26.4457],
    ],
  },
  kerala: {
    type: "LineString",
    coordinates: [
      [76.29, 9.965],
      [76.2673, 9.9312],
      [76.31, 10.02],
      [76.357, 10.1004],
    ],
  },
  tamil_nadu: {
    type: "LineString",
    coordinates: [
      [80.21, 13.14],
      [80.1844, 13.1912],
      [80.14, 13.05],
      [80.1, 12.9249],
    ],
  },
};

export async function findSafeRoute(params: {
  sessionId: string;
  vehicleLat: number;
  vehicleLng: number;
  warehouseLat: number;
  warehouseLng: number;
  centerLat: number;
  centerLng: number;
  region: Region;
}): Promise<SafeRouteResult | null> {
  const supabase = getSupabaseServerClient();

  const { data: hazardsData } = await supabase
    .from("hazards")
    .select("geojson, active")
    .eq("active", true)
    .or(`session_id.is.null,session_id.eq.${params.sessionId}`);

  const activeHazards = (hazardsData ?? []) as Array<{
    geojson: Polygon;
    active: boolean;
  }>;

  const coordsKey = `${params.vehicleLng.toFixed(3)},${params.vehicleLat.toFixed(3)};${params.warehouseLng.toFixed(3)},${params.warehouseLat.toFixed(3)};${params.centerLng.toFixed(3)},${params.centerLat.toFixed(3)}`;

  let routes = osrmCache.get(coordsKey);
  if (!routes) {
    const url = `https://router.project-osrm.org/route/v1/driving/${coordsKey}?overview=full&geometries=geojson&alternatives=true`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if (res.ok) {
        const json = await res.json();
        if (json.code === "Ok" && Array.isArray(json.routes)) {
          routes = json.routes.map(
            (r: { geometry: LineString; duration: number; distance: number }) => ({
              geometry: r.geometry,
              duration: r.duration,
              distance: r.distance,
            })
          );
          osrmCache.set(coordsKey, routes!);
        }
      }
    } catch {
      // OSRM unreachable; will check fallback
    }
  }

  if (routes && routes.length > 0) {
    const sorted = [...routes].sort((a, b) => a.duration - b.duration);
    for (const candidate of sorted) {
      if (!routeIntersectsHazards(candidate.geometry, activeHazards)) {
        const durationMin = Math.round((candidate.duration / 60) * 10) / 10;
        const distanceKm = Math.round((candidate.distance / 1000) * 10) / 10;
        await logger.log(
          params.sessionId,
          "MARG",
          "info",
          `Safe route locked (${distanceKm} km, ~${durationMin} min), clearing ${activeHazards.length} active hazard(s).`,
          { distanceKm, durationMin }
        );
        return {
          route: candidate.geometry,
          durationMin,
          distanceKm,
          usedFallbackCache: false,
        };
      }
    }

    await logger.log(
      params.sessionId,
      "MARG",
      "warn",
      `All ${sorted.length} OSRM route(s) intersect active hazards.`,
      { hazardCount: activeHazards.length }
    );
    return null;
  }

  // Fallback to precomputed route if OSRM failed
  const fallbackRoute = DEMO_FALLBACK_ROUTES[params.region];
  if (!routeIntersectsHazards(fallbackRoute, activeHazards)) {
    await logger.log(
      params.sessionId,
      "MARG",
      "warn",
      `OSRM unavailable; using cached regional corridor for ${params.region.toUpperCase()}.`,
      { usedFallbackCache: true }
    );
    return {
      route: fallbackRoute,
      durationMin: 35,
      distanceKm: 28,
      usedFallbackCache: true,
    };
  }

  return null;
}
