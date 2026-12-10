import { getSupabaseServerClient } from "./supabase-server";

export interface NotificationPayload {
  sessionId: string;
  recipientLabel: string;
  body: string;
  location?: { lat: number; lng: number; label: string };
}

export interface NotificationResult {
  channel: "telegram" | "preview";
  status: "delivered" | "preview_only" | "failed";
  error?: string;
}

export interface Notifier {
  send(payload: NotificationPayload): Promise<NotificationResult>;
}

export class DatabasePreviewNotifier implements Notifier {
  async send(payload: NotificationPayload): Promise<NotificationResult> {
    const supabase = getSupabaseServerClient();
    const { error } = await supabase.from("notifications").insert({
      session_id: payload.sessionId,
      recipient_label: payload.recipientLabel,
      channel: "preview",
      body: payload.body,
      location: payload.location ?? null,
      status: "preview_only",
    });

    if (error) {
      return {
        channel: "preview",
        status: "failed",
        error: error.message,
      };
    }

    return {
      channel: "preview",
      status: "preview_only",
    };
  }
}
