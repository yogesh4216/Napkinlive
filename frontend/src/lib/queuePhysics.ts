export interface SimNodeMetrics {
  id: string;
  arrivalRps: number;
  utilization: number;
  effectiveLatencyMs: number;
  dropRatePct: number;
  isBottleneck: boolean;
}

interface PhysNode {
  id: string;
  capacity_rps: number;
  base_latency_ms: number;
  status?: string;
}

interface PhysEdge {
  source: string;
  target: string;
  traffic_split?: number;
}

/**
 * Order nodes so every node comes after the nodes that feed it.
 * Cycles (e.g. a retry loop drawn in the sketch) are broken by ignoring the
 * edge that closes the loop, so traffic can never be counted twice.
 */
function flowOrder(nodes: PhysNode[], edges: PhysEdge[]): { order: string[]; backEdges: Set<PhysEdge> } {
  const ids = new Set(nodes.map((n) => n.id));
  const out: Record<string, PhysEdge[]> = {};
  nodes.forEach((n) => (out[n.id] = []));
  edges.forEach((e) => {
    if (ids.has(e.source) && ids.has(e.target)) out[e.source].push(e);
  });

  const state: Record<string, 0 | 1 | 2> = {}; // 0 new, 1 visiting, 2 done
  const postOrder: string[] = [];
  const backEdges = new Set<PhysEdge>();

  const visit = (id: string) => {
    state[id] = 1;
    for (const e of out[id]) {
      if (state[e.target] === 1) backEdges.add(e);
      else if (!state[e.target]) visit(e.target);
    }
    state[id] = 2;
    postOrder.push(id);
  };

  // Start from entry points (no incoming edges), then anything left (pure cycles).
  const hasIncoming = new Set(edges.map((e) => e.target));
  nodes.filter((n) => !hasIncoming.has(n.id)).forEach((n) => !state[n.id] && visit(n.id));
  nodes.forEach((n) => !state[n.id] && visit(n.id));

  return { order: postOrder.reverse(), backEdges };
}

export function computeGraphPhysics(
  incomingRps: number,
  nodes: PhysNode[],
  edges: PhysEdge[]
): Record<string, SimNodeMetrics> {
  const metrics: Record<string, SimNodeMetrics> = {};
  if (nodes.length === 0) return metrics;

  const byId: Record<string, PhysNode> = {};
  nodes.forEach((n) => (byId[n.id] = n));
  const validEdges = edges.filter((e) => byId[e.source] && byId[e.target] && e.source !== e.target);
  const { order, backEdges } = flowOrder(nodes, validEdges);
  const forwardEdges = validEdges.filter((e) => !backEdges.has(e));

  // External traffic enters at nodes with no (forward) incoming edges.
  const arrival: Record<string, number> = {};
  nodes.forEach((n) => (arrival[n.id] = 0));
  const hasIncoming = new Set(forwardEdges.map((e) => e.target));
  let entries = nodes.filter((n) => !hasIncoming.has(n.id));
  if (entries.length === 0) entries = [byId[order[0]]];
  entries.forEach((n) => (arrival[n.id] = incomingRps / entries.length));

  // Single pass in flow order: each node forwards what it can serve.
  const outgoing: Record<string, PhysEdge[]> = {};
  forwardEdges.forEach((e) => (outgoing[e.source] ||= []).push(e));
  for (const id of order) {
    const node = byId[id];
    if (node.status === "down") continue;
    const served = Math.min(arrival[id], node.capacity_rps);
    for (const e of outgoing[id] || []) {
      arrival[e.target] += served * (e.traffic_split ?? 1.0);
    }
  }

  nodes.forEach((node) => {
    const lambda = arrival[node.id] || 0;
    const mu = node.status === "down" ? 1 : Math.max(node.capacity_rps, 1);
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
