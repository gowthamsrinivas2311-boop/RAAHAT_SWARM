import { NextResponse } from "next/server";
import type { LineString } from "geojson";
import { processPendingRequests } from "@/agents/sarathi";
import { getServerEnv } from "@/lib/env";
import { advanceAlongRoute } from "@/lib/geo";
import { logger } from "@/lib/logger";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { SimTickInputSchema } from "@/lib/schemas";
import { getSupabaseServerClient } from "@/lib/supabase-server";

export async function POST(req: Request) {
  const ip = getClientIp(req);
  if (!checkRateLimit(`sim-tick:${ip}`, 120, 60_000)) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = SimTickInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid sessionId" }, { status: 400 });
  }

  const { sessionId } = parsed.data;
  const supabase = getSupabaseServerClient();
  const compression = getServerEnv().SIM_TIME_COMPRESSION;

  // 1. Advance active en_route deliveries
  const { data: activeDeliveries } = await supabase
    .from("deliveries")
    .select("id, request_id, vehicle_id, route, eta_min, progress")
    .eq("session_id", sessionId)
    .eq("status", "en_route");

  let updated = 0;
  for (const del of activeDeliveries ?? []) {
    const etaSec = Math.max(10, (del.eta_min as number) * 60);
    const step = Math.max(0.06, compression / etaSec);
    const nextProgress = Math.min(1, (del.progress as number) + step);
    const pos = advanceAlongRoute(del.route as LineString, nextProgress);

    if (nextProgress >= 1) {
      await Promise.all([
        supabase
          .from("deliveries")
          .update({
            progress: 1,
            status: "delivered",
            completed_at: new Date().toISOString(),
          })
          .eq("id", del.id),
        supabase
          .from("vehicles")
          .update({
            lat: pos.lat,
            lng: pos.lng,
            bearing: pos.bearing,
            status: "delivered",
          })
          .eq("id", del.vehicle_id),
        supabase
          .from("relief_requests")
          .update({ status: "delivered" })
          .eq("id", del.request_id),
      ]);
      await logger.log(
        sessionId,
        "DOOT",
        "info",
        "Delivery arrived at relief center. Vehicle will auto-recycle to idle shortly.",
        { deliveryId: del.id, vehicleId: del.vehicle_id, requestId: del.request_id }
      );
    } else {
      await Promise.all([
        supabase
          .from("deliveries")
          .update({ progress: nextProgress })
          .eq("id", del.id),
        supabase
          .from("vehicles")
          .update({ lat: pos.lat, lng: pos.lng, bearing: pos.bearing })
          .eq("id", del.vehicle_id),
      ]);
    }
    updated += 1;
  }

  // 2. Auto-recycle vehicles that finished > 6 seconds ago
  const sixSecAgo = new Date(Date.now() - 6000).toISOString();
  const { data: completed } = await supabase
    .from("deliveries")
    .select("vehicle_id")
    .eq("session_id", sessionId)
    .eq("status", "delivered")
    .lt("completed_at", sixSecAgo);

  if (completed && completed.length > 0) {
    const vehicleIds = completed.map((c) => c.vehicle_id);
    await supabase
      .from("vehicles")
      .update({ status: "idle", session_id: null })
      .in("id", vehicleIds)
      .eq("status", "delivered");

    // Dispatch any queued pending requests in priority order
    await processPendingRequests(sessionId);
  }

  return NextResponse.json({
    updated,
    activeCount: (activeDeliveries ?? []).length,
  });
}
