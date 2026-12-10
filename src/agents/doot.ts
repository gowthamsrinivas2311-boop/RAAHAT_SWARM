import type { LineString } from "geojson";
import { findNearestVehicle, type VehicleCandidate } from "@/lib/geo";
import { logger } from "@/lib/logger";
import { type Notifier } from "@/lib/notifier";
import { TelegramNotifier } from "@/lib/telegram";
import type { ReliefItem } from "@/lib/schemas";
import { getSupabaseServerClient } from "@/lib/supabase-server";

export interface DispatchResult {
  deliveryId: string;
  vehicleId: string;
  callsign: string;
  notificationStatus: string;
}

export async function dispatchDelivery(params: {
  sessionId: string;
  requestId: string;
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
  notifier?: Notifier;
}): Promise<DispatchResult> {
  const supabase = getSupabaseServerClient();
  const notifier = params.notifier ?? new TelegramNotifier();

  const { data: vehiclesData, error: vErr } = await supabase
    .from("vehicles")
    .select("id, callsign, region, lat, lng, status, capacity");

  if (vErr || !vehiclesData || vehiclesData.length === 0) {
    throw new Error("No vehicles available in fleet.");
  }

  const vehicles = vehiclesData as VehicleCandidate[];
  let chosen = findNearestVehicle(
    vehicles,
    params.warehouseLat,
    params.warehouseLng,
    params.qty
  );

  // Fallback: if no idle vehicle with capacity, pick any idle vehicle, or soonest-freeing
  if (!chosen) {
    const idleAny = vehicles.filter((v) => v.status === "idle");
    if (idleAny.length > 0) {
      chosen = { vehicle: idleAny[0], distanceKm: 0 };
      await logger.log(
        params.sessionId,
        "DOOT",
        "warn",
        `No idle vehicle with capacity >= ${params.qty}; assigning ${idleAny[0].callsign} (cap ${idleAny[0].capacity}).`,
        { vehicleId: idleAny[0].id }
      );
    } else {
      chosen = { vehicle: vehicles[0], distanceKm: 0 };
      await logger.log(
        params.sessionId,
        "DOOT",
        "warn",
        `All vehicles busy; reassigning ${vehicles[0].callsign} to prevent dispatch stall.`,
        { vehicleId: vehicles[0].id }
      );
    }
  }

  const vehicle = chosen.vehicle;

  // Create delivery
  const { data: delivery, error: dErr } = await supabase
    .from("deliveries")
    .insert({
      session_id: params.sessionId,
      request_id: params.requestId,
      vehicle_id: vehicle.id,
      warehouse_id: params.warehouseId,
      route: params.route,
      eta_min: params.etaMin,
      progress: 0,
      status: "en_route",
    })
    .select("id")
    .single();

  if (dErr || !delivery) {
    throw new Error(`Failed to create delivery: ${dErr?.message}`);
  }

  // Update vehicle status, request status, and decrement inventory
  await Promise.all([
    supabase
      .from("vehicles")
      .update({ status: "en_route", session_id: params.sessionId })
      .eq("id", vehicle.id),
    supabase
      .from("relief_requests")
      .update({ status: "dispatched" })
      .eq("id", params.requestId),
    supabase.rpc("decrement_inventory", {
      p_warehouse_id: params.warehouseId,
      p_item: params.item,
      p_qty: params.qty,
    }).then(({ error }) => {
      if (error) {
        // Fallback direct update if RPC not present
        return supabase
          .from("inventory")
          .select("qty")
          .eq("warehouse_id", params.warehouseId)
          .eq("item", params.item)
          .single()
          .then(({ data }) => {
            if (data) {
              return supabase
                .from("inventory")
                .update({ qty: Math.max(0, data.qty - params.qty) })
                .eq("warehouse_id", params.warehouseId)
                .eq("item", params.item);
            }
          });
      }
    }),
  ]);

  const msgBody = `DISPATCH ${vehicle.callsign}: ${params.qty} ${params.item.replace("_", " ")} from ${params.warehouseName} → ${params.centerName}. ETA ~${Math.round(params.etaMin)} min.`;

  let notificationStatus = "preview_only";
  try {
    const res = await notifier.send({
      sessionId: params.sessionId,
      recipientLabel: `${vehicle.callsign} / ${params.centerName}`,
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
      {}
    );
  }

  await logger.log(
    params.sessionId,
    "DOOT",
    "info",
    `Dispatched ${vehicle.callsign} (${params.qty} ${params.item}) → ${params.centerName}.`,
    { deliveryId: delivery.id, vehicleId: vehicle.id, etaMin: params.etaMin }
  );

  return {
    deliveryId: delivery.id,
    vehicleId: vehicle.id,
    callsign: vehicle.callsign,
    notificationStatus,
  };
}
