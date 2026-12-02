"use client";

import { memo, useMemo, useState } from "react";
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
import { typeLabel } from "@/lib/format";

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
      return "border-line";
    case "degraded":
      return "border-warn ring-4 ring-warn/15";
    case "down":
      return "border-bad ring-4 ring-bad/15";
    default:
      return "border-line";
  }
}

function statusDot(status: string): string {
  switch (status) {
    case "healthy":
      return "bg-ok";
    case "degraded":
      return "bg-warn animate-pulse";
    case "down":
      return "bg-bad animate-pulse";
    default:
      return "bg-line-strong";
  }
}

function SystemNode({ data }: NodeProps) {
  const nodeData = data as unknown as SystemNodeData;
  const { label, node_type, status, icon_url, metrics } = nodeData;
  const Icon = iconMap[node_type] || Server;

  const isBottleneck = metrics?.isBottleneck ?? false;
  const [loadedIconUrl, setLoadedIconUrl] = useState<string | null>(null);
  const iconLoaded = Boolean(icon_url) && loadedIconUrl === icon_url;

  const containerClass = useMemo(
    () =>
      `relative rounded-[18px] border ${statusColor(
        status
      )} ${
        isBottleneck && status === "healthy" ? "!border-bad ring-4 ring-bad/15" : ""
      } bg-panel px-4 py-3.5 min-w-[210px] transition-all duration-300 shadow-card hover:shadow-float`,
    [status, isBottleneck]
  );

  return (
    <div className={containerClass}>
      <Handle
        type="target"
        position={Position.Left}
        className="!bg-panel !border-2 !border-accent !w-3 !h-3"
      />

      {/* Header */}
      <div className="flex items-center gap-2.5 mb-3">
        <div className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-accent-soft shrink-0">
          {/* Type icon; a generated icon image replaces it only once it has loaded. */}
          <Icon size={17} className={`text-accent ${iconLoaded ? "invisible" : ""}`} />
          {icon_url ? (
            <img
              key={icon_url}
              src={icon_url}
              alt=""
              className={iconLoaded ? "absolute w-6 h-6 rounded" : "hidden"}
              onLoad={() => setLoadedIconUrl(icon_url)}
            />
          ) : null}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-[13px] font-semibold text-ink truncate">
            {label}
          </h3>
          <span className="text-[11px] font-medium text-ink-3">
            {typeLabel(node_type)}
          </span>
        </div>
        <span className={`w-2 h-2 rounded-full shrink-0 ${statusDot(status)}`} />
      </div>

      {/* Real-time Math Physics Metrics (Little's Law) */}
      {metrics && (
        <div className="grid grid-cols-3 gap-1 text-center bg-subtle rounded-xl px-1.5 py-2">
          <div>
            <div className="text-[10px] font-medium text-ink-3">RPS</div>
            <div className="text-[13px] font-semibold text-accent">
              {metrics.arrivalRps.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-medium text-ink-3">Latency</div>
            <div
              className={`text-[13px] font-semibold ${
                metrics.effectiveLatencyMs > 500
                  ? "text-bad"
                  : metrics.effectiveLatencyMs > 100
                  ? "text-warn"
                  : "text-ok"
              }`}
            >
              {metrics.effectiveLatencyMs > 9000
                ? "FAIL"
                : `${metrics.effectiveLatencyMs}ms`}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-medium text-ink-3">Util</div>
            <div
              className={`text-[13px] font-semibold ${
                metrics.utilization >= 0.95
                  ? "text-bad"
                  : metrics.utilization >= 0.75
                  ? "text-warn"
                  : "text-ok"
              }`}
            >
              {(metrics.utilization * 100).toFixed(0)}%
            </div>
          </div>
        </div>
      )}

      {/* Bottleneck / Drop Alert Pill */}
      {isBottleneck && (
        <div className="flex items-center gap-1.5 mt-2.5 px-2.5 py-1 rounded-full bg-bad/10 w-fit">
          <AlertTriangle size={12} className="text-bad shrink-0" />
          <span className="text-[11px] text-bad font-semibold">
            {metrics?.dropRatePct
              ? `Dropping ${metrics.dropRatePct}% of requests`
              : "Queue saturated"}
          </span>
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        className="!bg-panel !border-2 !border-accent !w-3 !h-3"
      />
    </div>
  );
}

export default memo(SystemNode);
