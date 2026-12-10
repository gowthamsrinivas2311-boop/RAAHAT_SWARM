import { z } from "zod";
import { callGroqWithFallback } from "@/lib/groq";
import { logger } from "@/lib/logger";
import type { Notifier } from "@/lib/notifier";
import type { Region, ReliefItem } from "@/lib/schemas";
import { getSupabaseServerClient } from "@/lib/supabase-server";
import { findCandidateWarehouses } from "./bhandar";
import { dispatchDelivery } from "./doot";
import { refreshWeatherHazards } from "./drishti";
import { findSafeRoute } from "./marg";

const OrchestrationPlanSchema = z.object({
  rationale: z.string().min(1).max(240),
});

export interface OrchestrateResult {
  status: "dispatched" | "escalated";
  deliveryId?: string;
  callsign?: string;
  reason: string;
}

export async function orchestrateReliefRequest(params: {
  sessionId: string;
  requestId: string;
  centerId: string;
  item: ReliefItem;
  qty: number;
  notifier?: Notifier;
}): Promise<OrchestrateResult> {
  const supabase = getSupabaseServerClient();

  await supabase
    .from("relief_requests")
    .update({ status: "planning" })
    .eq("id", params.requestId);

  const { data: center, error: cErr } = await supabase
    .from("relief_centers")
    .select("id, name, region, lat, lng")
    .eq("id", params.centerId)
    .single();

  if (cErr || !center) {
    await logger.log(
      params.sessionId,
      "SARATHI",
      "critical",
      `Relief center ${params.centerId} not found.`,
      {}
    );
    await supabase
      .from("relief_requests")
      .update({ status: "failed" })
      .eq("id", params.requestId);
    return { status: "escalated", reason: "Relief center not found." };
  }

  await logger.log(
    params.sessionId,
    "SARATHI",
    "info",
    `Coordinating ${params.qty} ${params.item} for ${center.name} (${(center.region as string).toUpperCase()}).`,
    { requestId: params.requestId }
  );

  // 1. DRISHTI: Weather & Hazards
  await refreshWeatherHazards(params.sessionId);

  // 2. BHANDAR: Candidate Warehouses
  const candidates = await findCandidateWarehouses({
    sessionId: params.sessionId,
    centerLat: center.lat,
    centerLng: center.lng,
    centerRegion: center.region as Region,
    item: params.item,
    qty: params.qty,
  });

  if (candidates.length === 0) {
    await supabase
      .from("relief_requests")
      .update({ status: "failed" })
      .eq("id", params.requestId);
    await logger.log(
      params.sessionId,
      "SARATHI",
      "critical",
      `ESCALATION: No warehouse has ${params.qty} ${params.item} available.`,
      { requestId: params.requestId }
    );
    return { status: "escalated", reason: "Insufficient inventory across all warehouses." };
  }

  // 3. MARG: Find safe route with fallback across candidate warehouses
  for (const wh of candidates) {
    const safeRoute = await findSafeRoute({
      sessionId: params.sessionId,
      vehicleLat: wh.lat,
      vehicleLng: wh.lng,
      warehouseLat: wh.lat,
      warehouseLng: wh.lng,
      centerLat: center.lat,
      centerLng: center.lng,
      region: center.region as Region,
    });

    if (!safeRoute) {
      await logger.log(
        params.sessionId,
        "SARATHI",
        "warn",
        `Route from ${wh.name} blocked by hazards; falling back to next warehouse.`,
        { warehouseId: wh.warehouseId }
      );
      continue;
    }

    // 4. DOOT: Dispatch vehicle & notify
    const dispatch = await dispatchDelivery({
      sessionId: params.sessionId,
      requestId: params.requestId,
      warehouseId: wh.warehouseId,
      warehouseName: wh.name,
      warehouseLat: wh.lat,
      warehouseLng: wh.lng,
      centerName: center.name,
      centerLat: center.lat,
      centerLng: center.lng,
      item: params.item,
      qty: params.qty,
      route: safeRoute.route,
      etaMin: safeRoute.durationMin,
      notifier: params.notifier,
    });

    const { data: summary } = await callGroqWithFallback({
      systemPrompt:
        'You are SARATHI, the relief orchestrator. Return JSON: {"rationale": "<one concise sentence summarizing the dispatch>"}.',
      userPrompt: `Dispatched ${dispatch.callsign} with ${params.qty} ${params.item} from ${wh.name} to ${center.name} (${safeRoute.distanceKm} km, ETA ${safeRoute.durationMin} min).`,
      schema: OrchestrationPlanSchema,
      deterministicFallback: () => ({
        rationale: `Mission active: ${dispatch.callsign} en route from ${wh.name} to ${center.name} (ETA ${safeRoute.durationMin} min).`,
      }),
    });

    await logger.log(params.sessionId, "SARATHI", "info", summary.rationale, {
      deliveryId: dispatch.deliveryId,
      callsign: dispatch.callsign,
    });

    return {
      status: "dispatched",
      deliveryId: dispatch.deliveryId,
      callsign: dispatch.callsign,
      reason: summary.rationale,
    };
  }

  // All routes blocked -> escalate
  await supabase
    .from("relief_requests")
    .update({ status: "failed" })
    .eq("id", params.requestId);

  await logger.log(
    params.sessionId,
    "SARATHI",
    "critical",
    `ESCALATION: All routes to ${center.name} are blocked by active hazards. Manual air-drop or boat corridor required.`,
    { requestId: params.requestId }
  );

  return {
    status: "escalated",
    reason: "All routes blocked by active hazards.",
  };
}
