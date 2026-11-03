"use client";

import { memo, useMemo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  Server,
  Database,
  HardDrive,
  Layers,
  GitBranch,
  Brain,
  AlertTriangle,
  Radio,
} from "lucide-react";
import type { SimNodeMetrics } from "@/lib/queuePhysics";

interface SystemNodeData {
  label: string;
  node_type: string;
  status: "healthy" | "degraded" | "down";
  icon_url?: string;
  metrics?: SimNodeMetrics;
  [key: string]: unknown;
}

const iconMap: Record<
  string,
  React.ComponentType<{ className?: string; size?: number }>
> = {
  gateway: Layers,
  service: Server,
  database: Database,
  cache: HardDrive,
  queue: Radio,
  ml_model: Brain,
  load_balancer: GitBranch,
};

function statusColor(status: string): string {
  switch (status) {
    case "healthy":
      return "border-node-healthy shadow-[0_0_12px_rgba(57,255,20,0.3)]";
    case "degraded":
      return "border-node-degraded shadow-[0_0_12px_rgba(255,170,0,0.3)]";
    case "down":
      return "border-node-down shadow-[0_0_12px_rgba(255,51,102,0.3)]";
    default:
      return "border-gray-500";
  }
}

function statusDot(status: string): string {
  switch (status) {
    case "healthy":
      return "bg-node-healthy";
    case "degraded":
      return "bg-node-degraded animate-pulse";
    case "down":
      return "bg-node-down animate-pulse";
    default:
      return "bg-gray-500";
  }
}

function SystemNode({ data }: NodeProps) {
  const nodeData = data as unknown as SystemNodeData;
  const { label, node_type, status, icon_url, metrics } = nodeData;
  const Icon = iconMap[node_type] || Server;

  const isBottleneck = metrics?.isBottleneck ?? false;

  const containerClass = useMemo(
    () =>
      `relative rounded-xl border-2 ${statusColor(status)} bg-glass/80 backdrop-blur-md px-4 py-3 min-w-[180px] transition-all duration-300 ${
        isBottleneck ? "animate-pulse-glow" : ""
      }`,
    [status, isBottleneck]
  );

  return (
    <div className={containerClass}>
      <Handle
        type="target"
        position={Position.Left}
        className="!bg-cyber-cyan !border-cyber-cyan !w-2 !h-2"
      />

      {/* Header */}
      <div className="flex items-center gap-2 mb-2">
        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-obsidian/60">
          {icon_url ? (
            <img src={icon_url} alt={label} className="w-5 h-5 rounded" />
          ) : (
            <Icon size={18} className="text-cyber-cyan" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-semibold text-white truncate">{label}</h3>
          <span className="text-[10px] text-gray-400 uppercase tracking-wider">
            {node_type.replace(/_/g, " ")}
          </span>
        </div>
        <span className={`w-2 h-2 rounded-full ${statusDot(status)}`} />
      </div>

      {/* Metrics */}
      {metrics && (
        <div className="grid grid-cols-3 gap-1 text-center border-t border-white/10 pt-2">
          <div>
            <div className="text-[10px] text-gray-500 uppercase">RPS</div>
            <div className="text-xs font-mono text-cyber-cyan">
              {metrics.arrivalRps.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-gray-500 uppercase">Latency</div>
            <div
              className={`text-xs font-mono ${
                metrics.effectiveLatencyMs > 500
                  ? "text-node-down"
                  : metrics.effectiveLatencyMs > 200
                  ? "text-node-degraded"
                  : "text-cyber-green"
              }`}
            >
              {metrics.effectiveLatencyMs > 9000
                ? "DOWN"
                : `${metrics.effectiveLatencyMs}ms`}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-gray-500 uppercase">ρ</div>
            <div
              className={`text-xs font-mono ${
                metrics.utilization >= 0.95
                  ? "text-node-down"
                  : metrics.utilization >= 0.75
                  ? "text-node-degraded"
                  : "text-cyber-green"
              }`}
            >
              {metrics.utilization.toFixed(2)}
            </div>
          </div>
        </div>
      )}

      {/* Bottleneck warning */}
      {isBottleneck && (
        <div className="flex items-center gap-1 mt-2 px-2 py-1 rounded bg-node-down/10 border border-node-down/30">
          <AlertTriangle size={12} className="text-node-down" />
          <span className="text-[10px] text-node-down font-medium">
            {metrics?.dropRatePct
              ? `${metrics.dropRatePct}% drop`
              : "BOTTLENECK"}
          </span>
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        className="!bg-cyber-cyan !border-cyber-cyan !w-2 !h-2"
      />
    </div>
  );
}

export default memo(SystemNode);
