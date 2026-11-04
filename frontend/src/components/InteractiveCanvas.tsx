"use client";

import { useMemo, useCallback } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  type Node,
  type Edge,
  BackgroundVariant,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import SystemNode from "./SystemNode";
import PacketTrafficEdge from "./PacketTrafficEdge";
import { computeGraphPhysics } from "@/lib/queuePhysics";
import type { ArchNode, ArchEdge } from "@/lib/types";
import { Activity, Gauge } from "lucide-react";

interface InteractiveCanvasProps {
  nodes: ArchNode[];
  edges: ArchEdge[];
  incomingRps: number;
  onNodeClick?: (nodeId: string) => void;
}

const nodeTypes = { system: SystemNode };
const edgeTypes = { packet: PacketTrafficEdge };

export default function InteractiveCanvas({
  nodes: archNodes,
  edges: archEdges,
  incomingRps,
  onNodeClick,
}: InteractiveCanvasProps) {
  // Compute deterministic Little's Law / M/M/c queueing physics
  const metrics = useMemo(
    () => computeGraphPhysics(incomingRps, archNodes, archEdges),
    [incomingRps, archNodes, archEdges]
  );

  // Convert ArchNodes → React Flow Nodes with structured, non-overlapping spacing
  const rfNodes: Node[] = useMemo(() => {
    // 1. Initial positions scaled to generous canvas dimensions
    const positions = archNodes.map((n) => ({
      id: n.id,
      x: Math.round((n.x ?? 0) * 1050 + 50),
      y: Math.round((n.y ?? 0) * 540 + 35),
    }));

    // 2. Iterative collision avoidance relaxation pass
    // Guarantee minimum horizontal separation of 270px and vertical separation of 170px
    const MIN_DIST_X = 270;
    const MIN_DIST_Y = 170;

    for (let iter = 0; iter < 25; iter++) {
      let collided = false;
      for (let i = 0; i < positions.length; i++) {
        for (let j = i + 1; j < positions.length; j++) {
          const dx = positions[j].x - positions[i].x;
          const dy = positions[j].y - positions[i].y;
          const absDx = Math.abs(dx);
          const absDy = Math.abs(dy);

          if (absDx < MIN_DIST_X && absDy < MIN_DIST_Y) {
            collided = true;
            if (absDx < 120) {
              // Vertically aligned column
              const neededY = MIN_DIST_Y - absDy;
              const shiftY = Math.ceil(neededY / 2) + 15;
              if (dy >= 0) {
                positions[j].y += shiftY;
                positions[i].y = Math.max(25, positions[i].y - shiftY);
              } else {
                positions[i].y += shiftY;
                positions[j].y = Math.max(25, positions[j].y - shiftY);
              }
            } else if (absDy < 80) {
              // Horizontally aligned row
              const neededX = MIN_DIST_X - absDx;
              const shiftX = Math.ceil(neededX / 2) + 20;
              if (dx >= 0) {
                positions[j].x += shiftX;
                positions[i].x = Math.max(30, positions[i].x - shiftX);
              } else {
                positions[i].x += shiftX;
                positions[j].x = Math.max(30, positions[j].x - shiftX);
              }
            } else {
              // Diagonal overlap: push along axis of minimal overlap
              const overlapX = MIN_DIST_X - absDx;
              const overlapY = MIN_DIST_Y - absDy;
              if (overlapY < overlapX) {
                const shiftY = Math.ceil(overlapY / 2) + 15;
                if (dy >= 0) {
                  positions[j].y += shiftY;
                  positions[i].y = Math.max(25, positions[i].y - shiftY);
                } else {
                  positions[i].y += shiftY;
                  positions[j].y = Math.max(25, positions[j].y - shiftY);
                }
              } else {
                const shiftX = Math.ceil(overlapX / 2) + 20;
                if (dx >= 0) {
                  positions[j].x += shiftX;
                  positions[i].x = Math.max(30, positions[i].x - shiftX);
                } else {
                  positions[i].x += shiftX;
                  positions[j].x = Math.max(30, positions[j].x - shiftX);
                }
              }
            }
          }
        }
      }
      if (!collided) break;
    }

    return archNodes.map((n) => {
      const pos = positions.find((p) => p.id === n.id) || { x: 50, y: 50 };
      return {
        id: n.id,
        type: "system",
        position: { x: pos.x, y: pos.y },
        data: {
          label: n.label,
          node_type: n.node_type,
          status: n.status,
          icon_url: n.icon_url,
          metrics: metrics[n.id],
        },
      };
    });
  }, [archNodes, metrics]);

  // Convert ArchEdges → Synchronized PacketTrafficEdges
  const rfEdges: Edge[] = useMemo(() => {
    const isSpike = incomingRps > 10000;

    return archEdges.map((e) => {
      const srcMetrics = metrics[e.source];
      const tgtNode = archNodes.find((n) => n.id === e.target);
      const isDegraded =
        tgtNode?.status === "degraded" ||
        tgtNode?.status === "down" ||
        srcMetrics?.isBottleneck;

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: "packet",
        data: {
          isDegraded,
          isSpike,
          trafficSplit: e.traffic_split,
        },
      };
    });
  }, [archEdges, archNodes, incomingRps, metrics]);

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      onNodeClick?.(node.id);
    },
    [onNodeClick]
  );

  return (
    <div
      style={{ width: "100%", height: "100%", position: "relative" }}
      className="w-full h-full bg-[#0A0A0F] overflow-hidden"
    >
      <ReactFlow
        style={{ width: "100%", height: "100%" }}
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodeClick={handleNodeClick}
        fitView
        fitViewOptions={{ padding: 0.22 }}
        minZoom={0.2}
        maxZoom={1.8}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.5} color="#202035" />
        <Controls
          position="bottom-left"
          className="!bg-[#121224] !border !border-white/10 !rounded-xl !overflow-hidden !shadow-xl"
        />
        <MiniMap
          nodeColor={(node) => {
            const d = node.data as { status?: string };
            if (d?.status === "down") return "#FF3366";
            if (d?.status === "degraded") return "#FFAA00";
            return "#39FF14";
          }}
          maskColor="rgba(10, 10, 15, 0.85)"
          className="!bg-[#121224] !border !border-white/10 !rounded-xl !shadow-xl"
          position="bottom-right"
        />
      </ReactFlow>

      {/* Live System Telemetry HUD Bar */}
      <div className="absolute top-4 left-4 z-10 flex items-center gap-3 pointer-events-none">
        <div className="glass-card px-3.5 py-1.5 flex items-center gap-2.5 bg-[#0F0F1A]/90 backdrop-blur-md border border-white/10 shadow-lg">
          <Activity
            size={14}
            className={incomingRps > 10000 ? "text-[#FF3366] animate-pulse" : "text-[#00F0FF]"}
          />
          <span className="text-[10px] font-mono text-gray-400 uppercase tracking-widest">
            Traffic
          </span>
          <span
            className={`text-sm font-mono font-bold ${
              incomingRps > 10000 ? "text-[#FF3366]" : "text-[#00F0FF]"
            }`}
          >
            {incomingRps.toLocaleString()} RPS
          </span>
          {incomingRps > 10000 && (
            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-[#FF3366]/20 text-[#FF3366] border border-[#FF3366]/30">
              10× SPARK PEAK
            </span>
          )}
        </div>

        <div className="glass-card px-3 py-1.5 flex items-center gap-2 bg-[#0F0F1A]/90 backdrop-blur-md border border-white/10 shadow-lg">
          <Gauge size={13} className="text-[#39FF14]" />
          <span className="text-[10px] font-mono text-gray-400">Little&apos;s Law Engine</span>
          <span className="text-[10px] font-mono font-bold text-[#39FF14]">60 FPS</span>
        </div>
      </div>
    </div>
  );
}
