import { getServerEnv } from "@/lib/env";
import { haversineDistanceKm } from "@/lib/geo";
import { logger } from "@/lib/logger";
import type { Region, ReliefItem } from "@/lib/schemas";
import { getSupabaseServerClient } from "@/lib/supabase-server";

export interface WarehouseCandidate {
  warehouseId: string;
  name: string;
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
}): Promise<WarehouseCandidate[]> {
  const supabase = getSupabaseServerClient();
  const maxDistKm = getServerEnv().MAX_WAREHOUSE_DISTANCE_KM;

  const { data: rows, error } = await supabase
    .from("inventory")
    .select(
      "qty, warehouses!inner(id, name, region, lat, lng)"
    )
    .eq("item", params.item)
    .gte("qty", params.qty);

  if (error || !rows) {
    await logger.log(
      params.sessionId,
      "BHANDAR",
      "critical",
      `Inventory query failed: ${error?.message ?? "unknown error"}`,
      {}
    );
    return [];
  }

  const candidates: WarehouseCandidate[] = rows.map((row: Record<string, unknown>) => {
    const wh = row.warehouses as {
      id: string;
      name: string;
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
      region: wh.region,
      lat: wh.lat,
      lng: wh.lng,
      availableQty: row.qty as number,
      distanceKm: Math.round(distanceKm * 10) / 10,
      interRegion,
      reason: interRegion
        ? `Inter-region backup (${wh.region}) • ${Math.round(distanceKm)} km • ${row.qty} ${params.item} in stock`
        : `Local depot (${wh.region}) • ${Math.round(distanceKm)} km • ${row.qty} ${params.item} in stock`,
    };
  });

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
      `No warehouse holds ${params.qty} ${params.item}.`,
      { item: params.item, qty: params.qty }
    );
  } else {
    const top = candidates[0];
    await logger.log(
      params.sessionId,
      "BHANDAR",
      top.interRegion ? "warn" : "info",
      `Ranked ${candidates.length} warehouse(s). Top: ${top.name} (${top.distanceKm} km${top.interRegion ? ", inter-region transfer" : ""}).`,
      { topWarehouseId: top.warehouseId, count: candidates.length }
    );
  }

  return candidates;
}
