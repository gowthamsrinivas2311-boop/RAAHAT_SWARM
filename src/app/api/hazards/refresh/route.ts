import { NextResponse } from "next/server";
import { refreshWeatherHazards } from "@/agents/drishti";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { SessionIdSchema } from "@/lib/schemas";

export async function POST(req: Request) {
  const ip = getClientIp(req);
  if (!checkRateLimit(`hazards-refresh:${ip}`, 15, 60_000)) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  let body: { sessionId?: unknown; force?: boolean } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = SessionIdSchema.safeParse(body.sessionId);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid sessionId" }, { status: 400 });
  }

  const result = await refreshWeatherHazards(parsed.data, Boolean(body.force));
  return NextResponse.json(result);
}
