import { NextResponse } from "next/server";
import { injectManualHazard } from "@/agents/drishti";
import { orchestrateReliefRequest } from "@/agents/sarathi";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { SessionIdSchema } from "@/lib/schemas";
import { getSupabaseServerClient } from "@/lib/supabase-server";

export const maxDuration = 60;

export async function POST(req: Request) {
  const ip = getClientIp(req);
  if (!checkRateLimit(`demo-run:${ip}`, 10, 60_000)) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  let body: { sessionId?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = SessionIdSchema.safeParse(body.sessionId);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid sessionId" }, { status: 400 });
  }

  const sessionId = parsed.data;
  const supabase = getSupabaseServerClient();

  // 1. Reset session first for clean demo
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

  // 2. Inject flood hazard across the Assam corridor
  await injectManualHazard({
    sessionId,
    region: "assam",
    lat: 26.28,
    lng: 91.62,
    radiusKm: 4,
    severity: 3,
    type: "flood",
  });

  // 3. Submit relief request for Nalbari Flood Camp (200 water_kits)
  const nalbariCenterId = "22222222-2222-4222-8222-222222222201";
  const { data: reqRow, error } = await supabase
    .from("relief_requests")
    .insert({
      session_id: sessionId,
      center_id: nalbariCenterId,
      item: "water_kits",
      qty: 200,
      priority: 1,
      status: "pending",
    })
    .select("id")
    .single();

  if (error || !reqRow) {
    return NextResponse.json(
      { error: "Failed to create demo request" },
      { status: 500 }
    );
  }

  // 4. Run SARATHI orchestration
  const result = await orchestrateReliefRequest({
    sessionId,
    requestId: reqRow.id,
    centerId: nalbariCenterId,
    item: "water_kits",
    qty: 200,
  });

  return NextResponse.json({
    requestId: reqRow.id,
    region: "assam",
    ...result,
  });
}
