import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { SessionIdSchema } from "@/lib/schemas";
import { getSupabaseServerClient } from "@/lib/supabase-server";

export async function POST(req: Request) {
  const ip = getClientIp(req);
  if (!checkRateLimit(`tg-link:${ip}`, 15, 60_000)) {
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

  const token = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const supabase = getSupabaseServerClient();

  const { error } = await supabase.from("telegram_links").insert({
    token,
    session_id: parsed.data,
    expires_at: expiresAt,
  });

  if (error) {
    return NextResponse.json(
      { error: "Failed to create Telegram link" },
      { status: 500 }
    );
  }

  const username =
    getServerEnv().NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ?? "RaahatSwarmBot";
  const url = `https://t.me/${username}?start=${token}`;

  return NextResponse.json({ token, url, expiresAt });
}
