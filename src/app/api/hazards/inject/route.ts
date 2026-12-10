import { NextResponse } from "next/server";
import { injectManualHazard } from "@/agents/drishti";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { HazardInjectInputSchema } from "@/lib/schemas";

export async function POST(req: Request) {
  const ip = getClientIp(req);
  if (!checkRateLimit(`hazards-inject:${ip}`, 30, 60_000)) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = HazardInjectInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const res = await injectManualHazard(parsed.data);
  return NextResponse.json(res);
}
