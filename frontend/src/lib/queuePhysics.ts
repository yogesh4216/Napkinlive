export interface SimNodeMetrics {
  id: string;
  arrivalRps: number;
  utilization: number;
  effectiveLatencyMs: number;
  dropRatePct: number;
  isBottleneck: boolean;
}

export function computeGraphPhysics(
  incomingRps: number,
  nodes: any[],
  edges: any[]
): Record<string, SimNodeMetrics> {
  const metrics: Record<string, SimNodeMetrics> = {};
  const arrivalMap: Record<string, number> = {};

  nodes.forEach((n) => (arrivalMap[n.id] = 0));
  const rootNodes = nodes.filter((n) => !edges.some((e) => e.target === n.id));
  rootNodes.forEach((r) => (arrivalMap[r.id] = incomingRps / Math.max(rootNodes.length, 1)));

  for (let pass = 0; pass < nodes.length; pass++) {
    edges.forEach((edge) => {
      const srcNode = nodes.find((n) => n.id === edge.source);
      if (!srcNode || srcNode.status === "down") return;
      const srcOut = Math.min(arrivalMap[srcNode.id] || 0, srcNode.capacity_rps);
      arrivalMap[edge.target] = (arrivalMap[edge.target] || 0) + srcOut * (edge.traffic_split ?? 1.0);
    });
  }

  nodes.forEach((node) => {
    const lambda = arrivalMap[node.id] || 0;
    const mu = node.status === "down" ? 1 : node.capacity_rps;
    const rho = lambda / mu;
    const clampedRho = Math.min(rho, 0.985);
    const effectiveLatencyMs =
      node.status === "down"
        ? 9999
        : Number((node.base_latency_ms * (1 + (clampedRho * clampedRho) / (1 - clampedRho))).toFixed(1));
    const dropRatePct = rho > 1.0 ? Number((((lambda - mu) / lambda) * 100).toFixed(1)) : 0;

    metrics[node.id] = {
      id: node.id,
      arrivalRps: Math.round(lambda),
      utilization: Number(rho.toFixed(2)),
      effectiveLatencyMs,
      dropRatePct,
      isBottleneck: rho >= 0.95 || node.status === "down",
    };
  });

  return metrics;
}
