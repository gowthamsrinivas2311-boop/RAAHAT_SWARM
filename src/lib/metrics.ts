export const PERSONS_PER_KIT = 4;

export const SLA_TARGETS_SIM_MIN: Record<number, number> = {
  1: 60, // Critical
  2: 120, // High
  3: 240, // Normal
};

export interface KpiDeliveryInput {
  id: string;
  request_id: string;
  status: string;
  eta_min: number;
  created_at?: string;
  route_candidates?: Array<{ status: "chosen" | "rejected" }>;
}

export interface KpiRequestInput {
  id: string;
  qty: number;
  priority: number;
  status: string;
  created_at?: string;
}

export interface ImpactKpis {
  kitsDelivered: number;
  peopleServedEst: number;
  avgResponseTimeMin: number;
  avgSimEtaMin: number;
  hazardsAvoided: number;
  reroutes: number;
}

export function computeImpactKpis(params: {
  requests: KpiRequestInput[];
  deliveries: KpiDeliveryInput[];
}): ImpactKpis {
  const reqMap = new Map(params.requests.map((r) => [r.id, r]));

  let kitsDelivered = 0;
  for (const r of params.requests) {
    if (r.status === "delivered") {
      kitsDelivered += r.qty;
    }
  }

  let totalEta = 0;
  let etaCount = 0;
  let totalRespMin = 0;
  let respCount = 0;
  let hazardsAvoided = 0;
  let reroutes = 0;

  for (const d of params.deliveries) {
    if (typeof d.eta_min === "number") {
      totalEta += d.eta_min;
      etaCount += 1;
    }

    const req = reqMap.get(d.request_id);
    if (req?.created_at && d.created_at) {
      const diffMin =
        (new Date(d.created_at).getTime() - new Date(req.created_at).getTime()) /
        60000;
      if (diffMin >= 0) {
        totalRespMin += diffMin;
        respCount += 1;
      }
    }

    const rejectedCount = (d.route_candidates ?? []).filter(
      (c) => c.status === "rejected"
    ).length;
    if (rejectedCount > 0) {
      hazardsAvoided += rejectedCount;
      reroutes += 1;
    }
  }

  return {
    kitsDelivered,
    peopleServedEst: kitsDelivered * PERSONS_PER_KIT,
    avgResponseTimeMin:
      respCount > 0 ? Math.round((totalRespMin / respCount) * 10) / 10 : 0,
    avgSimEtaMin: etaCount > 0 ? Math.round(totalEta / etaCount) : 0,
    hazardsAvoided,
    reroutes,
  };
}

export function computeSlaStatus(params: {
  priority: number;
  createdAt: string;
  status: string;
  nowMs?: number;
  simTimeCompression?: number;
}): {
  targetSimMin: number;
  remainingSimMin: number;
  breached: boolean;
} {
  const targetSimMin = SLA_TARGETS_SIM_MIN[params.priority] ?? 240;
  if (params.status === "delivered") {
    return { targetSimMin, remainingSimMin: targetSimMin, breached: false };
  }
  const nowMs = params.nowMs ?? Date.now();
  const compression = params.simTimeCompression ?? 12;
  const elapsedRealMin =
    Math.max(0, nowMs - new Date(params.createdAt).getTime()) / 60000;
  const elapsedSimMin = elapsedRealMin * compression;
  const remainingSimMin = Math.round(targetSimMin - elapsedSimMin);

  return {
    targetSimMin,
    remainingSimMin: Math.max(0, remainingSimMin),
    breached: remainingSimMin <= 0 && params.status !== "delivered",
  };
}
