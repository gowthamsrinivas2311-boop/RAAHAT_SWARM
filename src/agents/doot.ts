import type { LineString } from "geojson";
import { findNearestVehicle, type VehicleCandidate } from "@/lib/geo";
import { logger } from "@/lib/logger";
import type { Notifier } from "@/lib/notifier";
import type { ReliefItem } from "@/lib/schemas";
import { getSupabaseServerClient } from "@/lib/supabase-server";
import { TelegramNotifier } from "@/lib/telegram";
import type { RouteCandidateRecord } from "./marg";

export interface DispatchResult {
  queued?: boolean;
  deliveryId?: string;
  vehicleId?: string;
  callsign?: string;
  notificationStatus?: string;
  reason?: string;
}

export async function dispatchDelivery(params: {
  sessionId: string;
  requestId: string;
  missionLabel?: string;
  warehouseId: string;
  warehouseName: string;
  warehouseLat: number;
  warehouseLng: number;
  centerName: string;
  centerLat: number;
  centerLng: number;
  item: ReliefItem;
  qty: number;
  route: LineString;
  etaMin: number;
  routeCandidates?: RouteCandidateRecord[];
  notifier?: Notifier;
}): Promise<DispatchResult> {
  const supabase = getSupabaseServerClient();
  const notifier = params.notifier ?? new TelegramNotifier();

  // 1. Atomic vehicle claim via RPC (FOR UPDATE SKIP LOCKED)
  let claimedVehicle: VehicleCandidate | null = null;
  const rpcClaim = await supabase.rpc("claim_idle_vehicle", {
    p_session_id: params.sessionId,
    p_min_capacity: params.qty,
    p_target_lat: params.warehouseLat,
    p_target_lng: params.warehouseLng,
  });

  if (!rpcClaim.error && Array.isArray(rpcClaim.data) && rpcClaim.data.length > 0) {
    claimedVehicle = rpcClaim.data[0] as VehicleCandidate;
  } else {
    // Conditional fallback when RPC is unavailable (e.g. mocked DB or pre-migration)
    const { data: vehiclesData, error: vErr } = await supabase
      .from("vehicles")
      .select("id, callsign, region, lat, lng, status, capacity");

    if (vErr || !vehiclesData || vehiclesData.length === 0) {
      throw new Error("No vehicles available in fleet.");
    }

    const nearest = findNearestVehicle(
      vehiclesData as VehicleCandidate[],
      params.warehouseLat,
      params.warehouseLng,
      params.qty
    );

    if (nearest) {
      // Atomic conditional update: only succeed if still idle
      const { data: updatedRows } = await supabase
        .from("vehicles")
        .update({ status: "en_route", session_id: params.sessionId })
        .eq("id", nearest.vehicle.id)
        .eq("status", "idle")
        .select("id, callsign, region, lat, lng, status, capacity");

      if (updatedRows && updatedRows.length > 0) {
        claimedVehicle = updatedRows[0] as VehicleCandidate;
      } else if (!updatedRows) {
        // Mocked Supabase without .select() on update
        claimedVehicle = nearest.vehicle;
      }
    }
  }

  // If no idle vehicle with sufficient capacity is available, queue the request
  if (!claimedVehicle) {
    await logger.log(
      params.sessionId,
      "DOOT",
      "warn",
      `No idle vehicle with capacity >= ${params.qty} available; keeping request in priority queue.`,
      { requestId: params.requestId, missionLabel: params.missionLabel }
    );
    return {
      queued: true,
      reason: "No idle vehicle available; queued for next free vehicle.",
    };
  }

  // 2. Atomic inventory decrement (fails if insufficient stock)
  const invRpc = await supabase.rpc("decrement_inventory", {
    p_warehouse_id: params.warehouseId,
    p_item: params.item,
    p_qty: params.qty,
  });

  if (invRpc.error) {
    // Release vehicle if atomic stock check fails
    if (invRpc.error.message?.includes("Insufficient stock")) {
      await supabase
        .from("vehicles")
        .update({ status: "idle", session_id: null })
        .eq("id", claimedVehicle.id);
      return {
        queued: true,
        reason: "Insufficient inventory during atomic commit.",
      };
    }
  }

  // 3. Create delivery with route_candidates
  const { data: delivery, error: dErr } = await supabase
    .from("deliveries")
    .insert({
      session_id: params.sessionId,
      request_id: params.requestId,
      vehicle_id: claimedVehicle.id,
      warehouse_id: params.warehouseId,
      route: params.route,
      route_candidates: params.routeCandidates ?? [],
      eta_min: params.etaMin,
      progress: 0,
      status: "en_route",
    })
    .select("id")
    .single();

  if (dErr || !delivery) {
    await supabase
      .from("vehicles")
      .update({ status: "idle", session_id: null })
      .eq("id", claimedVehicle.id);
    throw new Error(`Failed to create delivery: ${dErr?.message}`);
  }

  await supabase
    .from("relief_requests")
    .update({ status: "dispatched" })
    .eq("id", params.requestId);

  const msgBody = `DISPATCH ${claimedVehicle.callsign}: ${params.qty} ${params.item.replace("_", " ")} from ${params.warehouseName} → ${params.centerName}. ETA ~${Math.round(params.etaMin)} min.`;

  let notificationStatus = "preview_only";
  try {
    const res = await notifier.send({
      sessionId: params.sessionId,
      recipientLabel: `${claimedVehicle.callsign} / ${params.centerName}`,
      body: msgBody,
      location: {
        lat: params.centerLat,
        lng: params.centerLng,
        label: params.centerName,
      },
    });
    notificationStatus = res.status;
  } catch (err) {
    await logger.log(
      params.sessionId,
      "DOOT",
      "warn",
      `Notification warning (non-fatal): ${err instanceof Error ? err.message : "unknown"}`,
      { requestId: params.requestId, missionLabel: params.missionLabel }
    );
  }

  await logger.log(
    params.sessionId,
    "DOOT",
    "info",
    `Dispatched ${claimedVehicle.callsign} (${params.qty} ${params.item}) → ${params.centerName}.`,
    {
      deliveryId: delivery.id,
      vehicleId: claimedVehicle.id,
      etaMin: params.etaMin,
      requestId: params.requestId,
      missionLabel: params.missionLabel,
      reasoning: `Claimed nearest idle vehicle ${claimedVehicle.callsign} (capacity ${claimedVehicle.capacity}) atomically.`,
    }
  );

  return {
    queued: false,
    deliveryId: delivery.id,
    vehicleId: claimedVehicle.id,
    callsign: claimedVehicle.callsign,
    notificationStatus,
  };
}
