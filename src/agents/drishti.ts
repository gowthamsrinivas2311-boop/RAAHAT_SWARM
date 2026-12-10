import { z } from "zod";
import { createCycloneCone, createHazardPolygon } from "@/lib/geo";
import { generateJson } from "@/lib/llm";
import { logger } from "@/lib/logger";
import type { Region } from "@/lib/schemas";
import { getSupabaseServerClient } from "@/lib/supabase-server";

export interface MonitorPoint {
  id: string;
  name: string;
  state: string;
  region: Region;
  lat: number;
  lng: number;
}

// 50 monitoring points spread across India, weighted toward flood & cyclone basins
export const INDIA_MONITOR_POINTS: MonitorPoint[] = [
  // Northeast / Brahmaputra
  { id: "wp-01", name: "Guwahati", state: "Assam", region: "northeast", lat: 26.1445, lng: 91.7362 },
  { id: "wp-02", name: "Nalbari", state: "Assam", region: "northeast", lat: 26.4457, lng: 91.4414 },
  { id: "wp-03", name: "Morigaon", state: "Assam", region: "northeast", lat: 26.2528, lng: 92.3408 },
  { id: "wp-04", name: "Jorhat", state: "Assam", region: "northeast", lat: 26.7509, lng: 94.2037 },
  { id: "wp-05", name: "Dibrugarh", state: "Assam", region: "northeast", lat: 27.4728, lng: 94.9120 },
  { id: "wp-06", name: "Silchar", state: "Assam", region: "northeast", lat: 24.8333, lng: 92.7789 },
  { id: "wp-07", name: "Itanagar", state: "Arunachal Pradesh", region: "northeast", lat: 27.0844, lng: 93.6053 },
  // East / Ganga-Kosi-Delta & Bay Coast
  { id: "wp-08", name: "Patna", state: "Bihar", region: "east", lat: 25.5941, lng: 85.1376 },
  { id: "wp-09", name: "Darbhanga", state: "Bihar", region: "east", lat: 26.1542, lng: 85.8918 },
  { id: "wp-10", name: "Supaul", state: "Bihar", region: "east", lat: 26.1235, lng: 86.6033 },
  { id: "wp-11", name: "Bhagalpur", state: "Bihar", region: "east", lat: 25.2425, lng: 86.9842 },
  { id: "wp-12", name: "Kolkata", state: "West Bengal", region: "east", lat: 22.5726, lng: 88.3639 },
  { id: "wp-13", name: "Sundarbans", state: "West Bengal", region: "east", lat: 22.3106, lng: 88.6579 },
  { id: "wp-14", name: "Malda", state: "West Bengal", region: "east", lat: 25.0108, lng: 88.1411 },
  { id: "wp-15", name: "Siliguri", state: "West Bengal", region: "east", lat: 26.7271, lng: 88.3953 },
  { id: "wp-16", name: "Bhubaneswar", state: "Odisha", region: "east", lat: 20.2961, lng: 85.8245 },
  { id: "wp-17", name: "Puri", state: "Odisha", region: "east", lat: 19.8135, lng: 85.8312 },
  { id: "wp-18", name: "Ganjam", state: "Odisha", region: "east", lat: 19.3150, lng: 84.7941 },
  { id: "wp-19", name: "Balasore", state: "Odisha", region: "east", lat: 21.4934, lng: 86.9135 },
  { id: "wp-20", name: "Ranchi", state: "Jharkhand", region: "east", lat: 23.3441, lng: 85.3096 },
  // South / Coastal & Western Ghats
  { id: "wp-21", name: "Vijayawada", state: "Andhra Pradesh", region: "south", lat: 16.5062, lng: 80.6480 },
  { id: "wp-22", name: "Kakinada", state: "Andhra Pradesh", region: "south", lat: 16.9891, lng: 82.2475 },
  { id: "wp-23", name: "Visakhapatnam", state: "Andhra Pradesh", region: "south", lat: 17.6868, lng: 83.2185 },
  { id: "wp-24", name: "Nellore", state: "Andhra Pradesh", region: "south", lat: 14.4426, lng: 79.9865 },
  { id: "wp-25", name: "Hyderabad", state: "Telangana", region: "south", lat: 17.3850, lng: 78.4867 },
  { id: "wp-26", name: "Khammam", state: "Telangana", region: "south", lat: 17.2473, lng: 80.1514 },
  { id: "wp-27", name: "Chennai", state: "Tamil Nadu", region: "south", lat: 13.0827, lng: 80.2707 },
  { id: "wp-28", name: "Cuddalore", state: "Tamil Nadu", region: "south", lat: 11.7480, lng: 79.7714 },
  { id: "wp-29", name: "Nagapattinam", state: "Tamil Nadu", region: "south", lat: 10.7672, lng: 79.8449 },
  { id: "wp-30", name: "Kochi", state: "Kerala", region: "south", lat: 9.9312, lng: 76.2673 },
  { id: "wp-31", name: "Alappuzha", state: "Kerala", region: "south", lat: 9.4981, lng: 76.3388 },
  { id: "wp-32", name: "Idukki", state: "Kerala", region: "south", lat: 9.8494, lng: 76.9809 },
  { id: "wp-33", name: "Bengaluru", state: "Karnataka", region: "south", lat: 12.9716, lng: 77.5946 },
  { id: "wp-34", name: "Mangaluru", state: "Karnataka", region: "south", lat: 12.9141, lng: 74.8560 },
  // West / Konkan & Gujarat
  { id: "wp-35", name: "Mumbai", state: "Maharashtra", region: "west", lat: 19.0760, lng: 72.8777 },
  { id: "wp-36", name: "Ratnagiri", state: "Maharashtra", region: "west", lat: 16.9902, lng: 73.3120 },
  { id: "wp-37", name: "Kolhapur", state: "Maharashtra", region: "west", lat: 16.7050, lng: 74.2433 },
  { id: "wp-38", name: "Nagpur", state: "Maharashtra", region: "west", lat: 21.1458, lng: 79.0882 },
  { id: "wp-39", name: "Surat", state: "Gujarat", region: "west", lat: 21.1702, lng: 72.8311 },
  { id: "wp-40", name: "Porbandar", state: "Gujarat", region: "west", lat: 21.6417, lng: 69.6293 },
  { id: "wp-41", name: "Ahmedabad", state: "Gujarat", region: "west", lat: 23.0225, lng: 72.5714 },
  { id: "wp-42", name: "Jaipur", state: "Rajasthan", region: "west", lat: 26.9124, lng: 75.7873 },
  // North & Central
  { id: "wp-43", name: "Lucknow", state: "Uttar Pradesh", region: "north", lat: 26.8467, lng: 80.9462 },
  { id: "wp-44", name: "Gorakhpur", state: "Uttar Pradesh", region: "north", lat: 26.7606, lng: 83.3732 },
  { id: "wp-45", name: "Varanasi", state: "Uttar Pradesh", region: "north", lat: 25.3176, lng: 82.9739 },
  { id: "wp-46", name: "Dehradun", state: "Uttarakhand", region: "north", lat: 30.3165, lng: 78.0322 },
  { id: "wp-47", name: "Chamoli", state: "Uttarakhand", region: "north", lat: 30.4027, lng: 79.3210 },
  { id: "wp-48", name: "Mandi", state: "Himachal Pradesh", region: "north", lat: 31.7088, lng: 76.9320 },
  { id: "wp-49", name: "Delhi", state: "Delhi", region: "north", lat: 28.6139, lng: 77.2090 },
  { id: "wp-50", name: "Srinagar", state: "Jammu & Kashmir", region: "north", lat: 34.0837, lng: 74.7973 },
];

const WEATHER_CACHE_TTL_MS = 12 * 60 * 1000;
let lastWeatherRefreshAt = 0;

const RiskAssessmentSchema = z.object({
  summary: z.string().min(1).max(240),
});

export function computeWeatherRiskScore(
  precipitationMm: number,
  windSpeedKmh: number
): number {
  const score = precipitationMm * 2.5 + windSpeedKmh * 0.8;
  return Math.max(0, Math.min(100, Math.round(score)));
}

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
      "Using cached 50-point national weather telemetry (refreshed within 12m).",
      { cached: true, pointsMonitored: INDIA_MONITOR_POINTS.length }
    );
    return {
      refreshed: false,
      hazardsCreated: 0,
      summary: "National weather telemetry is current (cached).",
    };
  }

  const lats = INDIA_MONITOR_POINTS.map((p) => p.lat).join(",");
  const lngs = INDIA_MONITOR_POINTS.map((p) => p.lng).join(",");
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lngs}&current=precipitation,wind_speed_10m`;

  let weatherData: Array<{
    current?: { precipitation?: number; wind_speed_10m?: number };
  }> = [];

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (res.ok) {
      const json = await res.json();
      weatherData = Array.isArray(json) ? json : [json];
    }
  } catch {
    await logger.log(
      sessionId,
      "DRISHTI",
      "warn",
      "Open-Meteo unreachable; retaining existing national weather grid.",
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
  const updatedIso = new Date().toISOString();

  const flagged: Array<{ point: MonitorPoint; precip: number; wind: number }> =
    [];

  const pointRows = INDIA_MONITOR_POINTS.map((pt, idx) => {
    const cur = weatherData[idx]?.current;
    const precip = cur?.precipitation ?? 0;
    const wind = cur?.wind_speed_10m ?? 0;
    const riskScore = computeWeatherRiskScore(precip, wind);
    if (precip >= 15 || wind >= 45) {
      flagged.push({ point: pt, precip, wind });
    }
    return {
      id: pt.id,
      name: pt.name,
      state: pt.state,
      region: pt.region,
      lat: pt.lat,
      lng: pt.lng,
      precipitation: precip,
      wind_speed: wind,
      risk_score: riskScore,
      updated_at: updatedIso,
    };
  });

  // Persist 50-point national grid (non-fatal if migration 002 not yet run)
  await supabase
    .from("weather_points")
    .upsert(pointRows, { onConflict: "id" })
    .then(() => {});

  if (flagged.length > 0) {
    const rows = flagged.map(({ point, precip, wind }) => ({
      session_id: null,
      region: point.region,
      state: point.state,
      type: precip >= 15 ? "flood" : "cyclone_wind",
      severity: precip >= 30 || wind >= 65 ? 3 : 2,
      geojson: createHazardPolygon(point.lat, point.lng, 8),
      source: "weather",
      active: true,
    }));
    await supabase.from("hazards").insert(rows);
  }

  const { data: assessment, usedFallback } = await generateJson({
    systemPrompt:
      'You are DRISHTI, a disaster weather monitor. Return JSON: {"summary": "<one concise sentence>"}.',
    userPrompt: `Monitored ${INDIA_MONITOR_POINTS.length} points across India. Flagged ${flagged.length} severe weather zones: ${flagged.map((f) => `${f.point.name} (${f.precip}mm, ${f.wind}km/h)`).join(", ") || "none"}.`,
    schema: RiskAssessmentSchema,
    deterministicFallback: () => ({
      summary:
        flagged.length > 0
          ? `Flagged ${flagged.length} severe weather hazard(s) across ${INDIA_MONITOR_POINTS.length} national stations.`
          : `All ${INDIA_MONITOR_POINTS.length} national monitoring stations report passable weather conditions.`,
    }),
  });

  const assessmentSummary = `${assessment.summary} ${usedFallback ? "(rule-based)" : "(Gemini reasoning)"}`;
  await logger.log(sessionId, "DRISHTI", "info", assessmentSummary, {
    pointsMonitored: INDIA_MONITOR_POINTS.length,
    hazardsCreated: flagged.length,
    reasoning: assessmentSummary,
  });

  return {
    refreshed: true,
    hazardsCreated: flagged.length,
    summary: assessmentSummary,
  };
}

export async function injectManualHazard(params: {
  sessionId: string;
  region: Region;
  state?: string;
  lat: number;
  lng: number;
  radiusKm: number;
  severity: number;
  type: "flood" | "cyclone" | "cyclone_wind";
  track?: Array<[number, number]>;
  label?: string;
  requestId?: string;
}): Promise<{ id: string }> {
  const supabase = getSupabaseServerClient();

  let geojson: Record<string, unknown>;
  if (params.type === "cyclone" && params.track && params.track.length >= 2) {
    const cone = createCycloneCone(params.track, params.radiusKm);
    geojson = {
      ...cone,
      label: params.label ?? "SAMPLE CYCLONE TRACK",
    };
  } else {
    geojson = {
      ...createHazardPolygon(params.lat, params.lng, params.radiusKm),
      label: params.label,
    };
  }

  const { data, error } = await supabase
    .from("hazards")
    .insert({
      session_id: params.sessionId,
      region: params.region,
      state: params.state ?? "Assam",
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
    `${params.type.toUpperCase()} hazard flagged in ${params.state ?? params.region.toUpperCase()} (severity ${params.severity}, ${params.radiusKm}km corridor).`,
    {
      hazardId: data.id,
      region: params.region,
      state: params.state,
      requestId: params.requestId,
      reasoning: `Hazard polygon registered by DRISHTI; MARG will evaluate route intersections against this ${params.type} zone.`,
    }
  );

  return { id: data.id };
}
