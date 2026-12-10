import { z } from "zod";
import { generateJson } from "@/lib/llm";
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
  status: "dispatched" | "queued" | "escalated";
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
      { requestId: params.requestId }
    );
    await supabase
      .from("relief_requests")
      .update({ status: "failed" })
      .eq("id", params.requestId);
    return { status: "escalated", reason: "Relief center not found." };
  }

  const missionLabel = `${params.qty} ${params.item} → ${center.name}`;

  await logger.log(
    params.sessionId,
    "SARATHI",
    "info",
    `Coordinating ${params.qty} ${params.item} for ${center.name} (${(center.region as string).toUpperCase()}).`,
    {
      requestId: params.requestId,
      missionLabel,
      reasoning: `Initiated multi-agent relief pipeline for ${center.name} requesting ${params.qty} ${params.item}.`,
    }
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
    requestId: params.requestId,
    missionLabel,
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
      `ESCALATION: No depot has ${params.qty} ${params.item} available.`,
      { requestId: params.requestId, missionLabel }
    );
    return {
      status: "escalated",
      reason: "Insufficient inventory across all depots.",
    };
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
      requestId: params.requestId,
      missionLabel,
    });

    if (!safeRoute) {
      await logger.log(
        params.sessionId,
        "SARATHI",
        "warn",
        `Route from ${wh.name} blocked by hazards; falling back to next depot.`,
        { warehouseId: wh.warehouseId, requestId: params.requestId, missionLabel }
      );
      continue;
    }

    // 4. DOOT: Atomic vehicle claim + dispatch
    const dispatch = await dispatchDelivery({
      sessionId: params.sessionId,
      requestId: params.requestId,
      missionLabel,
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
      routeCandidates: safeRoute.candidates,
      notifier: params.notifier,
    });

    if (dispatch.queued) {
      await supabase
        .from("relief_requests")
        .update({ status: "pending" })
        .eq("id", params.requestId);
      await logger.log(
        params.sessionId,
        "SARATHI",
        "warn",
        `Request queued: ${dispatch.reason ?? "awaiting idle vehicle"}.`,
        { requestId: params.requestId, missionLabel }
      );
      return {
        status: "queued",
        reason: dispatch.reason ?? "Queued awaiting idle vehicle.",
      };
    }

    const { data: summary, usedFallback } = await generateJson({
      systemPrompt:
        'You are SARATHI, the relief orchestrator. Return JSON: {"rationale": "<one concise sentence summarizing the dispatch>"}.',
      userPrompt: `Dispatched ${dispatch.callsign} with ${params.qty} ${params.item} from ${wh.name} to ${center.name} (${safeRoute.distanceKm} km, ETA ${safeRoute.durationMin} min). ${safeRoute.reasoningSummary}`,
      schema: OrchestrationPlanSchema,
      deterministicFallback: () => ({
        rationale: `Mission active: ${dispatch.callsign} en route from ${wh.name} to ${center.name} (ETA ${safeRoute.durationMin} min).`,
      }),
    });

    const rationale = `${summary.rationale} ${usedFallback ? "(rule-based)" : "(Gemini reasoning)"}`;
    await logger.log(params.sessionId, "SARATHI", "info", rationale, {
      requestId: params.requestId,
      missionLabel,
      deliveryId: dispatch.deliveryId,
      callsign: dispatch.callsign,
      reasoning: `${rationale} ${safeRoute.reasoningSummary}`,
    });

    return {
      status: "dispatched",
      deliveryId: dispatch.deliveryId,
      callsign: dispatch.callsign,
      reason: rationale,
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
    {
      requestId: params.requestId,
      missionLabel,
      reasoning:
        "Every candidate depot corridor intersected active flood or cyclone hazard polygons.",
    }
  );

  return {
    status: "escalated",
    reason: "All routes blocked by active hazards.",
  };
}

export async function processPendingRequests(
  sessionId: string
): Promise<OrchestrateResult[]> {
  const supabase = getSupabaseServerClient();
  const { data: pending } = await supabase
    .from("relief_requests")
    .select("id, center_id, item, qty, priority, created_at")
    .eq("session_id", sessionId)
    .eq("status", "pending")
    .order("priority", { ascending: true })
    .order("created_at", { ascending: true });

  const results: OrchestrateResult[] = [];
  for (const req of pending ?? []) {
    const res = await orchestrateReliefRequest({
      sessionId,
      requestId: req.id as string,
      centerId: req.center_id as string,
      item: req.item as ReliefItem,
      qty: req.qty as number,
    });
    results.push(res);
  }
  return results;
}
