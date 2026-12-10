import { describe, it, expect } from "vitest";
import {
  ReliefRequestInputSchema,
  HazardInjectInputSchema,
  SessionIdSchema,
} from "@/lib/schemas";

describe("zod schemas", () => {
  it("validates UUID session IDs", () => {
    expect(
      SessionIdSchema.safeParse("11111111-1111-4111-8111-111111111101").success
    ).toBe(true);
    expect(SessionIdSchema.safeParse("not-a-uuid").success).toBe(false);
  });

  it("validates relief request inputs", () => {
    const valid = ReliefRequestInputSchema.safeParse({
      sessionId: "11111111-1111-4111-8111-111111111101",
      centerId: "22222222-2222-4222-8222-222222222201",
      item: "water_kits",
      qty: 200,
      priority: 1,
    });
    expect(valid.success).toBe(true);

    const invalidItem = ReliefRequestInputSchema.safeParse({
      sessionId: "11111111-1111-4111-8111-111111111101",
      centerId: "22222222-2222-4222-8222-222222222201",
      item: "gold_bars",
      qty: 200,
    });
    expect(invalidItem.success).toBe(false);
  });

  it("validates hazard inject inputs", () => {
    const valid = HazardInjectInputSchema.safeParse({
      sessionId: "11111111-1111-4111-8111-111111111101",
      region: "assam",
      lat: 26.25,
      lng: 91.6,
      radiusKm: 5,
      severity: 3,
      type: "flood",
    });
    expect(valid.success).toBe(true);
  });
});
