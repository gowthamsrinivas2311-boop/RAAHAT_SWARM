import { z } from "zod";

export const AgentNameSchema = z.enum([
  "DRISHTI",
  "BHANDAR",
  "MARG",
  "DOOT",
  "SARATHI",
]);
export type AgentName = z.infer<typeof AgentNameSchema>;

export const LogLevelSchema = z.enum(["info", "warn", "critical"]);
export type LogLevel = z.infer<typeof LogLevelSchema>;

export const RegionSchema = z.string().min(2).max(40);
export type Region = z.infer<typeof RegionSchema>;

export const ReliefItemSchema = z.enum([
  "water_kits",
  "food_packs",
  "medical_kits",
  "blankets",
]);
export type ReliefItem = z.infer<typeof ReliefItemSchema>;

export const SessionIdSchema = z.string().uuid();

export const ReliefRequestInputSchema = z.object({
  sessionId: SessionIdSchema,
  centerId: z.string().uuid(),
  item: ReliefItemSchema,
  qty: z.number().int().min(1).max(10000),
  priority: z.number().int().min(1).max(3).default(2),
});
export type ReliefRequestInput = z.infer<typeof ReliefRequestInputSchema>;

export const HazardInjectInputSchema = z.object({
  sessionId: SessionIdSchema,
  region: RegionSchema,
  state: z.string().min(2).max(64).default("Assam"),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radiusKm: z.number().min(0.5).max(150).default(5),
  severity: z.number().int().min(1).max(3).default(3),
  type: z.enum(["flood", "cyclone", "cyclone_wind"]).default("flood"),
  track: z.array(z.tuple([z.number(), z.number()])).optional(),
  label: z.string().max(120).optional(),
});
export type HazardInjectInput = z.infer<typeof HazardInjectInputSchema>;

export const SimTickInputSchema = z.object({
  sessionId: SessionIdSchema,
});
export type SimTickInput = z.infer<typeof SimTickInputSchema>;

export const DemoScenarioSchema = z.enum([
  "assam_flood",
  "kerala_flood",
  "odisha_cyclone",
]);
export type DemoScenario = z.infer<typeof DemoScenarioSchema>;
