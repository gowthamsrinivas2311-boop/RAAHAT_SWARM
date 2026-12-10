import { NextResponse } from "next/server";
import { orchestrateReliefRequest } from "@/agents/sarathi";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { ReliefRequestInputSchema } from "@/lib/schemas";
import { getSupabaseServerClient } from "@/lib/supabase-server";

export const maxDuration = 60;

export async function POST(req: Request) {
  const ip = getClientIp(req);
  if (!checkRateLimit(`orchestrate:${ip}`, 20, 60_000)) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = ReliefRequestInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const { sessionId, centerId, item, qty, priority } = parsed.data;
  const supabase = getSupabaseServerClient();

  const { data: requestRow, error } = await supabase
    .from("relief_requests")
    .insert({
      session_id: sessionId,
      center_id: centerId,
      item,
      qty,
      priority,
      status: "pending",
    })
    .select("id")
    .single();

  if (error || !requestRow) {
    return NextResponse.json(
      { error: "Failed to create relief request" },
      { status: 500 }
    );
  }

  // Run orchestration (streams progress to agent_events via Realtime)
  const result = await orchestrateReliefRequest({
    sessionId,
    requestId: requestRow.id,
    centerId,
    item,
    qty,
  });

  return NextResponse.json({
    requestId: requestRow.id,
    ...result,
  });
}
