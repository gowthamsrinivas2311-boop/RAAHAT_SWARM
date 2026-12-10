import { getServerEnv } from "@/lib/env";
import { haversineDistanceKm } from "@/lib/geo";
import { generateText } from "@/lib/llm";
import { logger } from "@/lib/logger";
import type { Region, ReliefItem } from "@/lib/schemas";
import { getSupabaseServerClient } from "@/lib/supabase-server";

export interface WarehouseCandidate {
  warehouseId: string;
  name: string;
  state: string;
  region: Region;
  lat: number;
  lng: number;
  availableQty: number;
  distanceKm: number;
  interRegion: boolean;
  reason: string;
}

export async function findCandidateWarehouses(params: {
  sessionId: string;
  centerLat: number;
  centerLng: number;
  centerRegion: Region;
  item: ReliefItem;
  qty: number;
  requestId?: string;
  missionLabel?: string;
}): Promise<WarehouseCandidate[]> {
  const supabase = getSupabaseServerClient();
  const maxDistKm = getServerEnv().MAX_WAREHOUSE_DISTANCE_KM;

  const { data: rows, error } = await supabase
    .from("inventory")
    .select("qty, warehouses!inner(id, name, state, region, lat, lng)")
    .eq("item", params.item)
    .gte("qty", params.qty);

  if (error || !rows) {
    await logger.log(
      params.sessionId,
      "BHANDAR",
      "critical",
      `Inventory query failed: ${error?.message ?? "unknown error"}`,
      { requestId: params.requestId, missionLabel: params.missionLabel }
    );
    return [];
  }

  const candidates: WarehouseCandidate[] = rows.map(
    (row: Record<string, unknown>) => {
      const wh = row.warehouses as {
        id: string;
        name: string;
        state?: string;
        region: Region;
        lat: number;
        lng: number;
      };
      const distanceKm = haversineDistanceKm(
        wh.lat,
        wh.lng,
        params.centerLat,
        params.centerLng
      );
      const interRegion = wh.region !== params.centerRegion;
      return {
        warehouseId: wh.id,
        name: wh.name,
        state: wh.state ?? wh.region,
        region: wh.region,
        lat: wh.lat,
        lng: wh.lng,
        availableQty: row.qty as number,
        distanceKm: Math.round(distanceKm * 10) / 10,
        interRegion,
        reason: interRegion
          ? `Inter-region backup (${wh.state ?? wh.region}) • ${Math.round(distanceKm)} km • ${row.qty} ${params.item} in stock`
          : `Regional depot (${wh.state ?? wh.region}) • ${Math.round(distanceKm)} km • ${row.qty} ${params.item} in stock`,
      };
    }
  );

  // Prefer warehouses within maxDistKm, then sort by distance
  candidates.sort((a, b) => {
    const aWithin = a.distanceKm <= maxDistKm ? 0 : 1;
    const bWithin = b.distanceKm <= maxDistKm ? 0 : 1;
    if (aWithin !== bWithin) return aWithin - bWithin;
    return a.distanceKm - b.distanceKm;
  });

  if (candidates.length === 0) {
    await logger.log(
      params.sessionId,
      "BHANDAR",
      "critical",
      `No depot holds ${params.qty} ${params.item}.`,
      {
        item: params.item,
        qty: params.qty,
        requestId: params.requestId,
        missionLabel: params.missionLabel,
      }
    );
  } else {
    const top = candidates[0];
    const explanation = await generateText({
      systemPrompt: "You are BHANDAR, the relief inventory agent. Give one concise operational sentence.",
      userPrompt: `Ranked ${candidates.length} depots. Primary ${top.name}, ${top.distanceKm} km away, with ${top.availableQty} ${params.item}.`,
      deterministicFallback: () => top.reason,
      sessionId: params.sessionId,
      maxOutputTokens: 80,
    });
    const reasoning = `${explanation.data} ${explanation.usedFallback ? "(rule-based)" : "(Gemini reasoning)"}`;
    await logger.log(
      params.sessionId,
      "BHANDAR",
      top.interRegion ? "warn" : "info",
      `Ranked ${candidates.length} depot(s). Primary: ${top.name} (${top.distanceKm} km${top.interRegion ? ", inter-region transfer" : ""}).`,
      {
        topWarehouseId: top.warehouseId,
        count: candidates.length,
        requestId: params.requestId,
        missionLabel: params.missionLabel,
        reasoning,
      }
    );
  }

  return candidates;
}
