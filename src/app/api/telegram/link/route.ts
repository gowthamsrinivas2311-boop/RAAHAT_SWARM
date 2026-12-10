import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { SessionIdSchema } from "@/lib/schemas";
import { getSupabaseServerClient } from "@/lib/supabase-server";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const parsed = SessionIdSchema.safeParse(searchParams.get("sessionId"));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid sessionId" }, { status: 400 });
  }

  const supabase = getSupabaseServerClient();
  const { data } = await supabase
    .from("telegram_links")
    .select("token, chat_id, expires_at")
    .eq("session_id", parsed.data)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const username =
    getServerEnv().NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ?? "RaahatSwarmBot";

  if (!data) {
    return NextResponse.json({ connected: false, url: null });
  }

  return NextResponse.json({
    connected: data.chat_id !== null,
    url: `https://t.me/${username}?start=${data.token}`,
    expiresAt: data.expires_at,
  });
}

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

  return NextResponse.json({ token, url, expiresAt, connected: false });
}

export async function DELETE(req: Request) {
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

  const supabase = getSupabaseServerClient();
  const { error } = await supabase
    .from("telegram_links")
    .delete()
    .eq("session_id", parsed.data);

  if (error) {
    return NextResponse.json(
      { error: "Failed to disconnect Telegram" },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, connected: false });
}
