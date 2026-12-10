import { NextResponse } from "next/server";
import { z } from "zod";
import { injectManualHazard } from "@/agents/drishti";
import { processPendingRequests } from "@/agents/sarathi";
import { logger } from "@/lib/logger";
import { SLA_TARGETS_SIM_MIN } from "@/lib/metrics";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { DemoScenarioSchema, SessionIdSchema } from "@/lib/schemas";
import { getSupabaseServerClient } from "@/lib/supabase-server";

export const maxDuration = 60;

const DemoRunBodySchema = z.object({
  sessionId: SessionIdSchema,
  scenario: DemoScenarioSchema.default("assam_flood"),
});

export async function POST(req: Request) {
  const ip = getClientIp(req);
  if (!checkRateLimit(`demo-run:${ip}`, 15, 60_000)) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = DemoRunBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { sessionId, scenario } = parsed.data;
  const supabase = getSupabaseServerClient();

  try {
    // 1. Reset current session for clean scenario run
  await Promise.all([
    supabase.from("deliveries").delete().eq("session_id", sessionId),
    supabase.from("relief_requests").delete().eq("session_id", sessionId),
    supabase
      .from("hazards")
      .delete()
      .eq("session_id", sessionId)
      .eq("source", "manual"),
    supabase.from("agent_events").delete().eq("session_id", sessionId),
    supabase.from("notifications").delete().eq("session_id", sessionId),
    supabase
      .from("vehicles")
      .update({ status: "idle", session_id: null })
      .eq("session_id", sessionId),
  ]);

  let region = "northeast";
  const requestRows: Array<{
    session_id: string;
    center_id: string;
    item: string;
    qty: number;
    priority: number;
    sla_minutes: number;
    status: string;
  }> = [];

  if (scenario === "kerala_flood") {
    region = "south";
    await injectManualHazard({
      sessionId,
      region: "south",
      state: "Kerala",
      lat: 9.72,
      lng: 76.31,
      radiusKm: 6,
      severity: 3,
      type: "flood",
      label: "Kuttanad Basin Flood",
    });
    requestRows.push(
      {
        session_id: sessionId,
        center_id: "22222222-0000-4000-8000-000000000030", // Kuttanad Alappuzha Center
        item: "food_packs",
        qty: 250,
        priority: 1,
        sla_minutes: SLA_TARGETS_SIM_MIN[1],
        status: "pending",
      },
      {
        session_id: sessionId,
        center_id: "22222222-0000-4000-8000-000000000029", // Aluva Riverside Camp
        item: "medical_kits",
        qty: 150,
        priority: 2,
        sla_minutes: SLA_TARGETS_SIM_MIN[2],
        status: "pending",
      }
    );
  } else if (scenario === "odisha_cyclone") {
    region = "east";
    await injectManualHazard({
      sessionId,
      region: "east",
      state: "Odisha",
      lat: 19.65,
      lng: 85.9,
      radiusKm: 32,
      severity: 3,
      type: "cyclone",
      track: [
        [87.4, 18.3],
        [86.7, 18.95],
        [86.1, 19.45],
        [85.75, 19.72],
      ],
      label: "SAMPLE CYCLONE BAY-01",
    });
    requestRows.push(
      {
        session_id: sessionId,
        center_id: "22222222-0000-4000-8000-000000000013", // Puri Cyclone Shelter
        item: "water_kits",
        qty: 300,
        priority: 1,
        sla_minutes: SLA_TARGETS_SIM_MIN[1],
        status: "pending",
      },
      {
        session_id: sessionId,
        center_id: "22222222-0000-4000-8000-000000000014", // Ganjam Berhampur Camp
        item: "blankets",
        qty: 200,
        priority: 2,
        sla_minutes: SLA_TARGETS_SIM_MIN[2],
        status: "pending",
      }
    );
  } else {
    // Default: assam_flood
    region = "northeast";
    await injectManualHazard({
      sessionId,
      region: "northeast",
      state: "Assam",
      lat: 26.28,
      lng: 91.62,
      radiusKm: 5,
      severity: 3,
      type: "flood",
      label: "Brahmaputra Breach K-4",
    });
    requestRows.push({
      session_id: sessionId,
      center_id: "22222222-0000-4000-8000-000000000001", // Nalbari Flood Camp
      item: "water_kits",
      qty: 200,
      priority: 1,
      sla_minutes: SLA_TARGETS_SIM_MIN[1],
      status: "pending",
    });
  }

  const { error } = await supabase.from("relief_requests").insert(requestRows);
  if (error) {
    await logger.log(
      sessionId,
      "SARATHI",
      "critical",
      `Failed to create demo requests: ${error.message}`,
      { code: "DB_INSERT_FAILED" }
    );
    return NextResponse.json(
      { code: "DB_INSERT_FAILED", message: "Failed to create demo requests. Ensure Part 2 SQL migration is applied." },
      { status: 500 }
    );
  }

  const results = await processPendingRequests(sessionId);

  return NextResponse.json({
    scenario,
    region,
    results,
  });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unexpected orchestration error";
    await logger.log(sessionId, "SARATHI", "critical", `Mission aborted: ${msg}`, {
      code: "ORCHESTRATION_ERROR",
    });
    return NextResponse.json(
      { code: "ORCHESTRATION_ERROR", message: msg },
      { status: 500 }
    );
  }
}
