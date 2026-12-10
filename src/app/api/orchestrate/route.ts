import { NextResponse } from "next/server";
import { processPendingRequests } from "@/agents/sarathi";
import { SLA_TARGETS_SIM_MIN } from "@/lib/metrics";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { ReliefRequestInputSchema } from "@/lib/schemas";
import { getSupabaseServerClient } from "@/lib/supabase-server";

export const maxDuration = 60;

export async function POST(req: Request) {
  const ip = getClientIp(req);
  if (!checkRateLimit(`orchestrate:${ip}`, 25, 60_000)) {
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
      sla_minutes: SLA_TARGETS_SIM_MIN[priority] ?? 120,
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

  const results = await processPendingRequests(sessionId);

  return NextResponse.json({
    requestId: requestRow.id,
    results,
  });
}
