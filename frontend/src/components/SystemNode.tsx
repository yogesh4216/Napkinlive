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
      return "border-[#39FF14]/80 shadow-[0_0_16px_rgba(57,255,20,0.25)]";
    case "degraded":
      return "border-[#FFAA00] shadow-[0_0_20px_rgba(255,170,0,0.35)]";
    case "down":
      return "border-[#FF3366] shadow-[0_0_25px_rgba(255,51,102,0.45)]";
    default:
      return "border-gray-600 shadow-none";
  }
}

function statusDot(status: string): string {
  switch (status) {
    case "healthy":
      return "bg-[#39FF14] shadow-[0_0_8px_#39FF14]";
    case "degraded":
      return "bg-[#FFAA00] animate-pulse shadow-[0_0_10px_#FFAA00]";
    case "down":
      return "bg-[#FF3366] animate-pulse shadow-[0_0_10px_#FF3366]";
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
      `relative rounded-2xl border-2 ${statusColor(
        status
      )} bg-[#121224]/95 backdrop-blur-xl px-4 py-3 min-w-[200px] transition-all duration-300 shadow-2xl ${
        isBottleneck ? "animate-pulse" : ""
      }`,
    [status, isBottleneck]
  );

  return (
    <div className={containerClass}>
      <Handle
        type="target"
        position={Position.Left}
        className="!bg-[#00F0FF] !border-[#00F0FF] !w-2.5 !h-2.5 !shadow-[0_0_8px_#00F0FF]"
      />

      {/* Header */}
      <div className="flex items-center gap-2.5 mb-2.5">
        <div className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#0A0A0F] border border-white/10 shrink-0">
          {icon_url ? (
            <img src={icon_url} alt={label} className="w-5 h-5 rounded" />
          ) : (
            <Icon size={16} className="text-[#00F0FF]" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-xs font-bold text-white tracking-wide truncate">
            {label}
          </h3>
          <span className="text-[9px] font-mono text-gray-400 uppercase tracking-widest">
            {node_type.replace(/_/g, " ")}
          </span>
        </div>
        <span className={`w-2 h-2 rounded-full shrink-0 ${statusDot(status)}`} />
      </div>

      {/* Real-time Math Physics Metrics (Little's Law) */}
      {metrics && (
        <div className="grid grid-cols-3 gap-1.5 text-center bg-[#0A0A0F]/60 rounded-lg p-1.5 border border-white/5">
          <div>
            <div className="text-[9px] font-mono text-gray-500 uppercase">RPS</div>
            <div className="text-xs font-mono font-bold text-[#00F0FF]">
              {metrics.arrivalRps.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[9px] font-mono text-gray-500 uppercase">Latency</div>
            <div
              className={`text-xs font-mono font-bold ${
                metrics.effectiveLatencyMs > 500
                  ? "text-[#FF3366]"
                  : metrics.effectiveLatencyMs > 100
                  ? "text-[#FFAA00]"
                  : "text-[#39FF14]"
              }`}
            >
              {metrics.effectiveLatencyMs > 9000
                ? "FAIL"
                : `${metrics.effectiveLatencyMs}ms`}
            </div>
          </div>
          <div>
            <div className="text-[9px] font-mono text-gray-500 uppercase">Util (ρ)</div>
            <div
              className={`text-xs font-mono font-bold ${
                metrics.utilization >= 0.95
                  ? "text-[#FF3366]"
                  : metrics.utilization >= 0.75
                  ? "text-[#FFAA00]"
                  : "text-[#39FF14]"
              }`}
            >
              {(metrics.utilization * 100).toFixed(0)}%
            </div>
          </div>
        </div>
      )}

      {/* Bottleneck / Drop Alert Pill */}
      {isBottleneck && (
        <div className="flex items-center gap-1.5 mt-2 px-2 py-1 rounded-md bg-[#FF3366]/15 border border-[#FF3366]/40 shadow-sm animate-pulse">
          <AlertTriangle size={12} className="text-[#FF3366] shrink-0" />
          <span className="text-[10px] text-[#FF3366] font-mono font-bold">
            {metrics?.dropRatePct
              ? `DROP: ${metrics.dropRatePct}% PACKETS`
              : "QUEUE SATURATED"}
          </span>
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        className="!bg-[#00F0FF] !border-[#00F0FF] !w-2.5 !h-2.5 !shadow-[0_0_8px_#00F0FF]"
      />
    </div>
  );
}

export default memo(SystemNode);
