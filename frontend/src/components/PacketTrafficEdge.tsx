"use client";

import { BaseEdge, getBezierPath, type EdgeProps } from "@xyflow/react";
import { theme } from "@/lib/theme";

export default function PacketTrafficEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  data,
}: EdgeProps) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const isDegraded = Boolean(data?.isDegraded);
  const isSpike = Boolean(data?.isSpike);
  const trafficSplit = typeof data?.trafficSplit === "number" ? data.trafficSplit : undefined;

  const particleColor = isDegraded ? theme.bad : isSpike ? theme.warn : theme.accent;
  const duration = isSpike ? "0.85s" : "1.6s";
  const particleCount = isSpike ? 5 : 3;
  const particleRadius = isSpike ? 3.5 : 2.5;

  return (
    <g className="react-flow__edge-packet">
      {/* Background Glow Path */}
      <path
        d={edgePath}
        fill="none"
        stroke={particleColor}
        strokeWidth={isSpike ? 8 : 6}
        strokeOpacity={0.12}
        strokeLinecap="round"
      />

      {/* Main Base Edge */}
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          ...style,
          stroke: particleColor,
          strokeWidth: isSpike ? 2.5 : 1.8,
          strokeDasharray: "5 4",
          strokeOpacity: 0.7,
        }}
        markerEnd={markerEnd}
      />

      {/* Synchronized Photon Particles flowing along the exact wire curve */}
      {Array.from({ length: particleCount }).map((_, i) => (
        <circle
          key={`${id}-pkt-${i}`}
          r={particleRadius}
          fill={particleColor}
        >
          <animateMotion
            dur={duration}
            begin={`${(i * (parseFloat(duration) / particleCount)).toFixed(2)}s`}
            repeatCount="indefinite"
            path={edgePath}
          />
        </circle>
      ))}

      {/* Percentage Traffic Split Pill */}
      {trafficSplit !== undefined && trafficSplit < 1 && (
        <g transform={`translate(${labelX}, ${labelY})`}>
          <rect
            x={-18}
            y={-9}
            width={36}
            height={18}
            rx={9}
            fill={theme.panel}
            stroke={particleColor}
            strokeWidth={1}
            strokeOpacity={0.7}
          />
          <text
            x={0}
            y={3.5}
            textAnchor="middle"
            fill={particleColor}
            fontSize={9}
            fontFamily="var(--font-inter), system-ui, sans-serif"
            fontWeight="bold"
          >
            {Math.round(trafficSplit * 100)}%
          </text>
        </g>
      )}
    </g>
  );
}

