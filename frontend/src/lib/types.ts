export interface ArchNode {
  id: string;
  label: string;
  node_type:
    | "gateway"
    | "service"
    | "database"
    | "cache"
    | "queue"
    | "ml_model"
    | string;
  x: number;
  y: number;
  capacity_rps: number;
  base_latency_ms: number;
  status: "healthy" | "degraded" | "down";
  icon_url?: string;
}

export interface ArchEdge {
  id: string;
  source: string;
  target: string;
  traffic_split?: number;
  label?: string;
}

export interface StageMutation {
  reasoning_trace?: string;
  incoming_rps: number;
  focus_node_id?: string;
  nodes: ArchNode[];
  edges: ArchEdge[];
  sam_masks?: unknown;
  transcript?: string;
  generated_code?: string;
  verification_passed?: boolean;
  provenance_badges?: string[];
}
