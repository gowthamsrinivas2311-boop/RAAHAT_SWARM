import { z } from "zod";
import { createHazardPolygon } from "@/lib/geo";
import { callGroqWithFallback } from "@/lib/groq";
import { logger } from "@/lib/logger";
import type { Region } from "@/lib/schemas";
import { getSupabaseServerClient } from "@/lib/supabase-server";

interface MonitorPoint {
  name: string;
  region: Region;
  lat: number;
  lng: number;
}

// 15 monitoring points across the 3 flood-prone Indian regions
const INDIA_MONITOR_POINTS: MonitorPoint[] = [
  // Assam (5)
  { name: "Guwahati", region: "assam", lat: 26.1445, lng: 91.7362 },
  { name: "Nalbari", region: "assam", lat: 26.4457, lng: 91.4414 },
  { name: "Morigaon", region: "assam", lat: 26.2528, lng: 92.3408 },
  { name: "Barpeta", region: "assam", lat: 26.3229, lng: 91.0063 },
  { name: "Jorhat", region: "assam", lat: 26.7509, lng: 94.2037 },
  // Kerala (5)
  { name: "Kochi", region: "kerala", lat: 9.9312, lng: 76.2673 },
  { name: "Aluva", region: "kerala", lat: 10.1004, lng: 76.357 },
  { name: "Kuttanad", region: "kerala", lat: 9.45, lng: 76.4333 },
  { name: "Thrissur", region: "kerala", lat: 10.5276, lng: 76.2144 },
  { name: "Idukki", region: "kerala", lat: 9.8494, lng: 76.9809 },
  // Tamil Nadu (5)
  { name: "Chennai", region: "tamil_nadu", lat: 13.0827, lng: 80.2707 },
  { name: "Tambaram", region: "tamil_nadu", lat: 12.9249, lng: 80.1 },
  { name: "Cuddalore", region: "tamil_nadu", lat: 11.748, lng: 79.7714 },
  { name: "Kanchipuram", region: "tamil_nadu", lat: 12.8342, lng: 79.7036 },
  { name: "Nagapattinam", region: "tamil_nadu", lat: 10.7672, lng: 79.8449 },
];

const WEATHER_CACHE_TTL_MS = 12 * 60 * 1000; // 12 minutes
let lastWeatherRefreshAt = 0;

const RiskAssessmentSchema = z.object({
  summary: z.string().min(1).max(240),
});

export async function refreshWeatherHazards(
  sessionId: string,
  force = false
): Promise<{ refreshed: boolean; hazardsCreated: number; summary: string }> {
  const now = Date.now();
  if (!force && now - lastWeatherRefreshAt < WEATHER_CACHE_TTL_MS) {
    await logger.log(
      sessionId,
      "DRISHTI",
      "info",
      "Using cached national weather telemetry (refreshed within 12m).",
      { cached: true }
    );
    return {
      refreshed: false,
      hazardsCreated: 0,
      summary: "Weather telemetry is current (cached).",
    };
  }

  const lats = INDIA_MONITOR_POINTS.map((p) => p.lat).join(",");
  const lngs = INDIA_MONITOR_POINTS.map((p) => p.lng).join(",");
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lngs}&current=precipitation,wind_speed_10m`;

  let weatherData: Array<{
    current?: { precipitation?: number; wind_speed_10m?: number };
  }> = [];

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (res.ok) {
      const json = await res.json();
      weatherData = Array.isArray(json) ? json : [json];
    }
  } catch {
    await logger.log(
      sessionId,
      "DRISHTI",
      "warn",
      "Open-Meteo unreachable; retaining existing hazard map.",
      {}
    );
    return {
      refreshed: false,
      hazardsCreated: 0,
      summary: "Weather API timeout; existing hazards retained.",
    };
  }

  lastWeatherRefreshAt = now;
  const supabase = getSupabaseServerClient();

  const flagged: Array<{ point: MonitorPoint; precip: number; wind: number }> =
    [];

  INDIA_MONITOR_POINTS.forEach((pt, idx) => {
    const cur = weatherData[idx]?.current;
    const precip = cur?.precipitation ?? 0;
    const wind = cur?.wind_speed_10m ?? 0;
    if (precip >= 15 || wind >= 45) {
      flagged.push({ point: pt, precip, wind });
    }
  });

  if (flagged.length > 0) {
    const rows = flagged.map(({ point, precip, wind }) => ({
      session_id: null,
      region: point.region,
      type: precip >= 15 ? "flood" : "cyclone_wind",
      severity: precip >= 30 || wind >= 65 ? 3 : 2,
      geojson: createHazardPolygon(point.lat, point.lng, 6),
      source: "weather",
      active: true,
    }));
    await supabase.from("hazards").insert(rows);
  }

  const { data: assessment } = await callGroqWithFallback({
    systemPrompt:
      'You are DRISHTI, a disaster weather monitor. Return JSON: {"summary": "<one concise sentence>"}.',
    userPrompt: `Monitored ${INDIA_MONITOR_POINTS.length} points across India. Flagged ${flagged.length} severe weather zones: ${flagged.map((f) => `${f.point.name} (${f.precip}mm, ${f.wind}km/h)`).join(", ") || "none"}.`,
    schema: RiskAssessmentSchema,
    deterministicFallback: () => ({
      summary:
        flagged.length > 0
          ? `Flagged ${flagged.length} severe weather hazard(s) across monitored Indian corridors.`
          : "All 15 national monitoring stations report passable weather conditions.",
    }),
  });

  await logger.log(sessionId, "DRISHTI", "info", assessment.summary, {
    pointsMonitored: INDIA_MONITOR_POINTS.length,
    hazardsCreated: flagged.length,
  });

  return {
    refreshed: true,
    hazardsCreated: flagged.length,
    summary: assessment.summary,
  };
}

export async function injectManualHazard(params: {
  sessionId: string;
  region: Region;
  lat: number;
  lng: number;
  radiusKm: number;
  severity: number;
  type: string;
}): Promise<{ id: string }> {
  const supabase = getSupabaseServerClient();
  const geojson = createHazardPolygon(params.lat, params.lng, params.radiusKm);

  const { data, error } = await supabase
    .from("hazards")
    .insert({
      session_id: params.sessionId,
      region: params.region,
      type: params.type,
      severity: params.severity,
      geojson,
      source: "manual",
      active: true,
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(`Failed to inject hazard: ${error?.message}`);
  }

  await logger.log(
    params.sessionId,
    "DRISHTI",
    "warn",
    `Hazard injected in ${params.region.toUpperCase()}: ${params.type} (severity ${params.severity}, ${params.radiusKm}km radius).`,
    { hazardId: data.id, region: params.region, lat: params.lat, lng: params.lng }
  );

  return { id: data.id };
}
