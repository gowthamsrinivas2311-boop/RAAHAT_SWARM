import type { LineString, Polygon } from "geojson";
import { getRouteHazardIntersection } from "@/lib/geo";
import { generateText } from "@/lib/llm";
import { logger } from "@/lib/logger";
import type { Region } from "@/lib/schemas";
import { getSupabaseServerClient } from "@/lib/supabase-server";

export interface RouteCandidateRecord {
  label: string;
  geometry: LineString;
  durationMin: number;
  distanceKm: number;
  status: "chosen" | "rejected";
  rejectedByHazardId?: string | null;
  intersectionPoint?: [number, number] | null;
}

export interface SafeRouteResult {
  route: LineString;
  durationMin: number;
  distanceKm: number;
  usedFallbackCache: boolean;
  candidates: RouteCandidateRecord[];
  reasoningSummary: string;
}

const osrmCache = new Map<
  string,
  Array<{ geometry: LineString; duration: number; distance: number }>
>();

const DEMO_FALLBACK_ROUTES: Record<string, LineString> = {
  northeast: {
    type: "LineString",
    coordinates: [
      [91.7362, 26.1445],
      [91.85, 26.28],
      [91.72, 26.41],
      [91.4414, 26.4457],
    ],
  },
  south: {
    type: "LineString",
    coordinates: [
      [76.2673, 9.9312],
      [76.42, 9.85],
      [76.45, 9.62],
      [76.3388, 9.4981],
    ],
  },
  east: {
    type: "LineString",
    coordinates: [
      [85.8245, 20.2961],
      [85.45, 20.1],
      [85.05, 19.75],
      [84.7941, 19.315],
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
  requestId?: string;
  missionLabel?: string;
}): Promise<SafeRouteResult | null> {
  const supabase = getSupabaseServerClient();

  const { data: hazardsData } = await supabase
    .from("hazards")
    .select("id, type, geojson, active")
    .eq("active", true)
    .or(`session_id.is.null,session_id.eq.${params.sessionId}`);

  const activeHazards = (hazardsData ?? []) as Array<{
    id: string;
    type: string;
    geojson: Polygon;
    active: boolean;
  }>;

  const coordsKey = `${params.warehouseLng.toFixed(3)},${params.warehouseLat.toFixed(3)};${params.centerLng.toFixed(3)},${params.centerLat.toFixed(3)}`;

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
      // OSRM unreachable; will use regional fallback
    }
  }

  const candidateList: Array<{
    label: string;
    geometry: LineString;
    durationMin: number;
    distanceKm: number;
  }> = (routes ?? [])
    .slice()
    .sort((a, b) => a.duration - b.duration)
    .map((r, i) => ({
      label: `Route ${String.fromCharCode(65 + i)}`,
      geometry: r.geometry,
      durationMin: Math.round((r.duration / 60) * 10) / 10,
      distanceKm: Math.round((r.distance / 1000) * 10) / 10,
    }));

  // Also append regional detour candidate if available so MARG can route around hazards
  const regionalKey =
    params.region in DEMO_FALLBACK_ROUTES ? params.region : "northeast";
  const regionalDetour: LineString = {
    type: "LineString",
    coordinates: [
      [params.warehouseLng, params.warehouseLat],
      ...DEMO_FALLBACK_ROUTES[regionalKey].coordinates.slice(1, -1),
      [params.centerLng, params.centerLat],
    ],
  };

  if (candidateList.length === 0) {
    candidateList.push({
      label: "Route A (Regional)",
      geometry: regionalDetour,
      durationMin: 42,
      distanceKm: 34,
    });
  } else if (candidateList.length === 1) {
    // Provide a secondary detour candidate in case primary hits hazard
    const baseDur = candidateList[0].durationMin;
    candidateList.push({
      label: "Route B (Detour)",
      geometry: regionalDetour,
      durationMin: Math.round((baseDur + 11) * 10) / 10,
      distanceKm: Math.round((candidateList[0].distanceKm + 9.5) * 10) / 10,
    });
  }

  const evaluated: RouteCandidateRecord[] = [];
  let chosen: RouteCandidateRecord | null = null;

  for (const cand of candidateList) {
    const hit = getRouteHazardIntersection(cand.geometry, activeHazards);
    if (hit) {
      evaluated.push({
        ...cand,
        status: "rejected",
        rejectedByHazardId: hit.hazardId,
        intersectionPoint: hit.point,
      });
    } else if (!chosen) {
      chosen = {
        ...cand,
        status: "chosen",
        rejectedByHazardId: null,
        intersectionPoint: null,
      };
      evaluated.push(chosen);
    }
  }

  if (chosen) {
    const rejectedParts = evaluated
      .filter((c) => c.status === "rejected")
      .map(
        (c) =>
          `${c.label} rejected: crosses hazard ${String(c.rejectedByHazardId).slice(0, 6)}`
      );
    const deltaMin =
      evaluated[0] && evaluated[0].status === "rejected"
        ? ` (+${Math.max(1, Math.round(chosen.durationMin - evaluated[0].durationMin))} min)`
        : "";
    const reasoningSummary =
      rejectedParts.length > 0
        ? `${rejectedParts.join("; ")}. ${chosen.label} chosen${deltaMin}.`
        : `${chosen.label} chosen (${chosen.distanceKm} km, ~${chosen.durationMin} min), clear of ${activeHazards.length} hazard(s).`;

    const explanation = await generateText({
      systemPrompt: "You are MARG, the safe-routing agent. Give one concise operational sentence.",
      userPrompt: reasoningSummary,
      deterministicFallback: () => reasoningSummary,
      sessionId: params.sessionId,
      maxOutputTokens: 80,
    });
    const routeReasoning = `${explanation.data} ${explanation.usedFallback ? "(rule-based)" : "(Gemini reasoning)"}`;
    await logger.log(params.sessionId, "MARG", "info", reasoningSummary, {
      distanceKm: chosen.distanceKm,
      durationMin: chosen.durationMin,
      rejectedCount: rejectedParts.length,
      requestId: params.requestId,
      missionLabel: params.missionLabel,
      reasoning: routeReasoning,
    });

    return {
      route: chosen.geometry,
      durationMin: chosen.durationMin,
      distanceKm: chosen.distanceKm,
      usedFallbackCache: (routes?.length ?? 0) === 0,
      candidates: evaluated,
      reasoningSummary,
    };
  }

  await logger.log(
    params.sessionId,
    "MARG",
    "warn",
    `All ${evaluated.length} route candidate(s) intersect active hazards.`,
    {
      hazardCount: activeHazards.length,
      requestId: params.requestId,
      missionLabel: params.missionLabel,
      reasoning: evaluated
        .map((c) => `${c.label} hit hazard ${String(c.rejectedByHazardId).slice(0, 6)}`)
        .join("; "),
    }
  );
  return null;
}
