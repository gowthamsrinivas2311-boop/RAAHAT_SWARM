import { NextResponse } from "next/server";
import { z } from "zod";
import { orchestrateReliefRequest } from "@/agents/sarathi";
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSupabaseServerClient } from "@/lib/supabase-server";
import { telegramApiCall } from "@/lib/telegram";

const TelegramUpdateSchema = z.object({
  message: z
    .object({
      chat: z.object({ id: z.number() }),
      text: z.string().optional(),
    })
    .optional(),
  callback_query: z
    .object({
      id: z.string(),
      data: z.string().optional(),
      message: z
        .object({
          chat: z.object({ id: z.number() }),
        })
        .optional(),
    })
    .optional(),
});

export async function POST(req: Request) {
  const secret = getServerEnv().TELEGRAM_WEBHOOK_SECRET;
  const headerSecret = req.headers.get("x-telegram-bot-api-secret-token");
  if (secret && headerSecret !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = TelegramUpdateSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: true });
  }

  const supabase = getSupabaseServerClient();
  const update = parsed.data;

  // Handle callback queries (Accept / Delivered)
  if (update.callback_query) {
    const cb = update.callback_query;
    const chatId = cb.message?.chat.id;
    await telegramApiCall("answerCallbackQuery", {
      callback_query_id: cb.id,
      text:
        cb.data === "mark_delivered"
          ? "Marked as delivered!"
          : "Dispatch accepted!",
    });

    if (chatId) {
      const { data: link } = await supabase
        .from("telegram_links")
        .select("session_id")
        .eq("chat_id", chatId)
        .limit(1)
        .maybeSingle();

      if (link?.session_id) {
        await logger.log(
          link.session_id,
          "DOOT",
          "info",
          `Telegram driver action: ${cb.data === "mark_delivered" ? "Marked Delivered" : "Accepted Dispatch"}.`,
          { chatId, action: cb.data }
        );
      }
    }
    return NextResponse.json({ ok: true });
  }

  const msg = update.message;
  if (!msg || !msg.text) {
    return NextResponse.json({ ok: true });
  }

  const chatId = msg.chat.id;
  if (!checkRateLimit(`tg-chat:${chatId}`, 10, 3_600_000)) {
    await telegramApiCall("sendMessage", {
      chat_id: chatId,
      text: "Rate limit exceeded (10 requests/hour). Please wait.",
    });
    return NextResponse.json({ ok: true });
  }

  const text = msg.text.trim();

  // /start <token>
  if (text.startsWith("/start")) {
    const token = text.split(" ")[1];
    if (!token) {
      await telegramApiCall("sendMessage", {
        chat_id: chatId,
        text: "Welcome to RAAHAT SWARM. Use the 'Connect Telegram' button on the dashboard to link your session.",
      });
      return NextResponse.json({ ok: true });
    }

    const { data: link } = await supabase
      .from("telegram_links")
      .select("id, session_id, expires_at")
      .eq("token", token)
      .maybeSingle();

    if (!link || new Date(link.expires_at) < new Date()) {
      await telegramApiCall("sendMessage", {
        chat_id: chatId,
        text: "Link token is invalid or expired. Please generate a new one from the dashboard.",
      });
      return NextResponse.json({ ok: true });
    }

    await supabase
      .from("telegram_links")
      .update({ chat_id: chatId })
      .eq("id", link.id);

    await telegramApiCall("sendMessage", {
      chat_id: chatId,
      text: "✅ Linked to RAAHAT SWARM! You will receive live dispatch alerts here.\n\nCommands:\n/request — Dispatch 200 water_kits to Nalbari Flood Camp\n/status — Active deliveries\n/stop — Unlink session",
    });
    return NextResponse.json({ ok: true });
  }

  // Lookup linked session
  const { data: activeLink } = await supabase
    .from("telegram_links")
    .select("session_id")
    .eq("chat_id", chatId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!activeLink) {
    await telegramApiCall("sendMessage", {
      chat_id: chatId,
      text: "No active session linked. Click 'Connect Telegram' on the dashboard first.",
    });
    return NextResponse.json({ ok: true });
  }

  if (text === "/stop") {
    await supabase
      .from("telegram_links")
      .delete()
      .eq("chat_id", chatId);
    await telegramApiCall("sendMessage", {
      chat_id: chatId,
      text: "Unlinked from RAAHAT SWARM.",
    });
    return NextResponse.json({ ok: true });
  }

  if (text === "/status") {
    const { data: deliveries } = await supabase
      .from("deliveries")
      .select("id, status, eta_min")
      .eq("session_id", activeLink.session_id)
      .limit(5);

    const summary =
      deliveries && deliveries.length > 0
        ? deliveries
            .map((d) => `• ${d.id.slice(0, 8)}: ${d.status} (ETA ${Math.round(d.eta_min)}m)`)
            .join("\n")
        : "No active deliveries in this session.";

    await telegramApiCall("sendMessage", {
      chat_id: chatId,
      text: `📊 *Session Status*\n${summary}`,
      parse_mode: "Markdown",
    });
    return NextResponse.json({ ok: true });
  }

  if (text.startsWith("/request")) {
    const nalbariCenterId = "22222222-2222-4222-8222-222222222201";
    const { data: reqRow } = await supabase
      .from("relief_requests")
      .insert({
        session_id: activeLink.session_id,
        center_id: nalbariCenterId,
        item: "water_kits",
        qty: 200,
        priority: 1,
        status: "pending",
      })
      .select("id")
      .single();

    if (reqRow) {
      await orchestrateReliefRequest({
        sessionId: activeLink.session_id,
        requestId: reqRow.id,
        centerId: nalbariCenterId,
        item: "water_kits",
        qty: 200,
      });
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: true });
}
