import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST as demoRunPost } from "@/app/api/demo/run/route";
import { POST as telegramWebhookPost } from "@/app/api/telegram/webhook/route";
import { GET as healthGet } from "@/app/api/health/route";

vi.mock("@/agents/drishti", () => ({
  injectManualHazard: vi.fn().mockResolvedValue({ id: "haz-1" }),
}));

vi.mock("@/agents/sarathi", () => ({
  processPendingRequests: vi
    .fn()
    .mockResolvedValue([{ status: "dispatched", callsign: "ASM-01", reason: "OK" }]),
}));

vi.mock("@/lib/telegram", () => ({
  telegramApiCall: vi.fn().mockResolvedValue({ ok: true }),
}));

vi.mock("@/lib/logger", () => ({
  logger: {
    log: vi.fn().mockResolvedValue(undefined),
  },
}));

const mockSupabase = {
  from: vi.fn(() => ({
    delete: () => ({
      eq: () => ({
        eq: () => Promise.resolve({ error: null }),
      }),
    }),
    update: () => ({
      eq: () => Promise.resolve({ error: null }),
    }),
    insert: () => Promise.resolve({ error: null }),
    select: () => ({
      limit: () => Promise.resolve({ data: [], error: null }),
      eq: () => ({
        maybeSingle: () => Promise.resolve({ data: null, error: null }),
      }),
    }),
  })),
};

vi.mock("@/lib/supabase-server", () => ({
  getSupabaseServerClient: () => mockSupabase,
}));

describe("API Routes & Telegram Webhook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("POST /api/demo/run returns 400 on invalid sessionId", async () => {
    const req = new Request("http://localhost/api/demo/run", {
      method: "POST",
      body: JSON.stringify({ sessionId: "bad-id", scenario: "assam_flood" }),
    });
    const res = await demoRunPost(req);
    expect(res.status).toBe(400);
  });

  it("POST /api/demo/run dispatches Assam flood scenario successfully", async () => {
    const req = new Request("http://localhost/api/demo/run", {
      method: "POST",
      body: JSON.stringify({
        sessionId: "11111111-1111-4111-8111-111111111101",
        scenario: "assam_flood",
      }),
    });
    const res = await demoRunPost(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.scenario).toBe("assam_flood");
    expect(json.results[0].status).toBe("dispatched");
  });

  it("POST /api/telegram/webhook rejects invalid secret when configured", async () => {
    process.env.TELEGRAM_WEBHOOK_SECRET = "expected-secret";
    const req = new Request("http://localhost/api/telegram/webhook", {
      method: "POST",
      headers: { "x-telegram-bot-api-secret-token": "wrong-secret" },
      body: JSON.stringify({ message: { chat: { id: 123 }, text: "/status" } }),
    });
    const res = await telegramWebhookPost(req);
    expect(res.status).toBe(401);
    delete process.env.TELEGRAM_WEBHOOK_SECRET;
  });

  it("GET /api/health returns boolean checks without leaking secrets", async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(typeof json.env).toBe("boolean");
    expect(typeof json.database).toBe("boolean");
    expect(typeof json.tablesAndColumns).toBe("boolean");
    expect(typeof json.gemini).toBe("boolean");
  });
});
