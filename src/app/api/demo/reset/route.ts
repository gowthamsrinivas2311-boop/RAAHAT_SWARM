import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { SessionIdSchema } from "@/lib/schemas";
import { getSupabaseServerClient } from "@/lib/supabase-server";

export async function POST(req: Request) {
  const ip = getClientIp(req);
  if (!checkRateLimit(`demo-reset:${ip}`, 20, 60_000)) {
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

  return NextResponse.json({ ok: true, sessionId });
}
