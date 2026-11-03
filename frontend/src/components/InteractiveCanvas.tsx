"use client";

import { useMemo, useCallback, useRef, useEffect } from "react";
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
import { computeGraphPhysics, type SimNodeMetrics } from "@/lib/queuePhysics";
import type { ArchNode, ArchEdge } from "@/lib/types";

interface InteractiveCanvasProps {
  nodes: ArchNode[];
  edges: ArchEdge[];
  incomingRps: number;
  onNodeClick?: (nodeId: string) => void;
}

const nodeTypes = { system: SystemNode };

export default function InteractiveCanvas({
  nodes: archNodes,
  edges: archEdges,
  incomingRps,
  onNodeClick,
}: InteractiveCanvasProps) {
  const canvasOverlayRef = useRef<HTMLCanvasElement>(null);
  const animFrameRef = useRef<number>(0);

  // Compute queueing metrics
  const metrics = useMemo(
    () => computeGraphPhysics(incomingRps, archNodes, archEdges),
    [incomingRps, archNodes, archEdges]
  );

  // Convert ArchNodes → React Flow Nodes
  const rfNodes: Node[] = useMemo(
    () =>
      archNodes.map((n) => ({
        id: n.id,
        type: "system",
        position: { x: (n.x ?? 0) * 900, y: (n.y ?? 0) * 500 },
        data: {
          label: n.label,
          node_type: n.node_type,
          status: n.status,
          icon_url: n.icon_url,
          metrics: metrics[n.id],
        },
      })),
    [archNodes, metrics]
  );

  // Convert ArchEdges → React Flow Edges
  const rfEdges: Edge[] = useMemo(
    () =>
      archEdges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        animated: true,
        style: { stroke: "#00F0FF", strokeWidth: 2 },
        label: e.traffic_split !== undefined && e.traffic_split < 1
          ? `${Math.round(e.traffic_split * 100)}%`
          : undefined,
        labelStyle: { fill: "#9ca3af", fontSize: 10 },
      })),
    [archEdges]
  );

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      onNodeClick?.(node.id);
    },
    [onNodeClick]
  );

  // Particle animation overlay
  useEffect(() => {
    const canvas = canvasOverlayRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    type Particle = {
      x: number;
      y: number;
      tx: number;
      ty: number;
      progress: number;
      speed: number;
      color: string;
    };

    const particles: Particle[] = [];
    const spawnRate = Math.min(incomingRps / 500, 8);
    let lastSpawn = 0;

    function getParticleColor(nodeId: string): string {
      const m = metrics[nodeId];
      if (!m) return "#00F0FF";
      if (m.isBottleneck) return "#FF3366";
      if (m.utilization >= 0.75) return "#FFAA00";
      return "#00F0FF";
    }

    function animate(time: number) {
      if (!canvas || !ctx) return;
      canvas.width = canvas.clientWidth * window.devicePixelRatio;
      canvas.height = canvas.clientHeight * window.devicePixelRatio;
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
      ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);

      // Spawn particles along edges
      if (time - lastSpawn > 1000 / Math.max(spawnRate, 1)) {
        archEdges.forEach((edge) => {
          const srcNode = archNodes.find((n) => n.id === edge.source);
          const tgtNode = archNodes.find((n) => n.id === edge.target);
          if (!srcNode || !tgtNode || srcNode.status === "down") return;

          particles.push({
            x: (srcNode.x ?? 0) * 900 + 90,
            y: (srcNode.y ?? 0) * 500 + 30,
            tx: (tgtNode.x ?? 0) * 900,
            ty: (tgtNode.y ?? 0) * 500 + 30,
            progress: 0,
            speed: 0.008 + Math.random() * 0.012,
            color: getParticleColor(edge.source),
          });
        });
        lastSpawn = time;
      }

      // Update & draw particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.progress += p.speed;
        if (p.progress >= 1) {
          particles.splice(i, 1);
          continue;
        }
        const cx = p.x + (p.tx - p.x) * p.progress;
        const cy = p.y + (p.ty - p.y) * p.progress;
        const alpha = p.progress < 0.1 ? p.progress * 10 : p.progress > 0.9 ? (1 - p.progress) * 10 : 1;

        ctx.beginPath();
        ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha * 0.8;
        ctx.fill();

        // Glow
        ctx.beginPath();
        ctx.arc(cx, cy, 6, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha * 0.15;
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      animFrameRef.current = requestAnimationFrame(animate);
    }

    animFrameRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [archNodes, archEdges, incomingRps, metrics]);

  return (
    <div className="relative flex-1 h-full">
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        onNodeClick={handleNodeClick}
        fitView
        fitViewOptions={{ padding: 0.3 }}
        minZoom={0.3}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#333" />
        <Controls position="bottom-left" />
        <MiniMap
          nodeColor={(node) => {
            const d = node.data as { status?: string };
            if (d?.status === "down") return "#FF3366";
            if (d?.status === "degraded") return "#FFAA00";
            return "#39FF14";
          }}
          maskColor="rgba(10, 10, 15, 0.7)"
          position="bottom-right"
        />
      </ReactFlow>

      {/* Particle overlay */}
      <canvas
        ref={canvasOverlayRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{ zIndex: 10 }}
      />

      {/* RPS indicator */}
      <div className="absolute top-3 left-3 glass-card px-3 py-1.5 flex items-center gap-2 z-20">
        <span className="text-[10px] text-gray-400 uppercase tracking-wider">
          Traffic
        </span>
        <span className="text-sm font-mono text-cyber-cyan font-bold">
          {incomingRps.toLocaleString()} RPS
        </span>
      </div>
    </div>
  );
}

