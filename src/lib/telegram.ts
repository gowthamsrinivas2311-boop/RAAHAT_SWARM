import { getServerEnv } from "./env";
import type {
  NotificationPayload,
  NotificationResult,
  Notifier,
} from "./notifier";
import { getSupabaseServerClient } from "./supabase-server";

export async function telegramApiCall(
  method: string,
  body: Record<string, unknown>
): Promise<{ ok: boolean; description?: string }> {
  const token = getServerEnv().TELEGRAM_BOT_TOKEN;
  if (!token) {
    return { ok: false, description: "TELEGRAM_BOT_TOKEN not configured" };
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    return (await res.json()) as { ok: boolean; description?: string };
  } catch (err) {
    return {
      ok: false,
      description: err instanceof Error ? err.message : "Telegram fetch error",
    };
  }
}

export class TelegramNotifier implements Notifier {
  async send(payload: NotificationPayload): Promise<NotificationResult> {
    const supabase = getSupabaseServerClient();

    // Check if session has a linked Telegram chat
    const { data: link } = await supabase
      .from("telegram_links")
      .select("chat_id")
      .eq("session_id", payload.sessionId)
      .not("chat_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    let channel: "telegram" | "preview" = "preview";
    let status: "delivered" | "preview_only" | "failed" = "preview_only";

    if (link?.chat_id) {
      const msgRes = await telegramApiCall("sendMessage", {
        chat_id: link.chat_id,
        text: `🚨 *RAAHAT SWARM DISPATCH*\n${payload.body}`,
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [
            [
              { text: "✅ Accept", callback_data: "accept_delivery" },
              { text: "📦 Delivered", callback_data: "mark_delivered" },
            ],
          ],
        },
      });

      if (msgRes.ok && payload.location) {
        await telegramApiCall("sendLocation", {
          chat_id: link.chat_id,
          latitude: payload.location.lat,
          longitude: payload.location.lng,
        });
      }

      if (msgRes.ok) {
        channel = "telegram";
        status = "delivered";
      } else {
        channel = "telegram";
        status = "failed";
      }
    }

    await supabase.from("notifications").insert({
      session_id: payload.sessionId,
      recipient_label: payload.recipientLabel,
      channel,
      body: payload.body,
      location: payload.location ?? null,
      status,
    });

    return { channel, status };
  }
}
