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

export default function InteractiveCanvas({
  nodes: archNodes,
  edges: archEdges,
  incomingRps,
  onNodeClick,
}: InteractiveCanvasProps) {
  const canvasOverlayRef = useRef<HTMLCanvasElement>(null);
  const animFrameRef = useRef<number>(0);

  // Compute deterministic Little's Law / M/M/c queueing physics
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
        position: { x: (n.x ?? 0) * 880 + 30, y: (n.y ?? 0) * 480 + 20 },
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

  // Convert ArchEdges → React Flow Edges with glowing cyan paths
  const rfEdges: Edge[] = useMemo(
    () =>
      archEdges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        animated: true,
        style: {
          stroke: "#00F0FF",
          strokeWidth: 2.5,
          filter: "drop-shadow(0 0 6px rgba(0,240,255,0.6))",
        },
        label:
          e.traffic_split !== undefined && e.traffic_split < 1
            ? `${Math.round(e.traffic_split * 100)}%`
            : undefined,
        labelStyle: { fill: "#00F0FF", fontSize: 10, fontFamily: "monospace", fontWeight: 700 },
        labelBgStyle: { fill: "#0A0A0F", fillOpacity: 0.8 },
        labelBgPadding: [4, 2] as [number, number],
        labelBgBorderRadius: 4,
      })),
    [archEdges]
  );

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      onNodeClick?.(node.id);
    },
    [onNodeClick]
  );

  // 60 FPS HTML5 Canvas packet physics overlay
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
      size: number;
    };

    const particles: Particle[] = [];
    const spawnRate = Math.min(incomingRps / 400, 12);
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
      if (!canvas.clientWidth || !canvas.clientHeight) {
        animFrameRef.current = requestAnimationFrame(animate);
        return;
      }

      canvas.width = canvas.clientWidth * window.devicePixelRatio;
      canvas.height = canvas.clientHeight * window.devicePixelRatio;
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
      ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);

      // Spawn packets along topological edges
      if (time - lastSpawn > 1000 / Math.max(spawnRate, 1)) {
        archEdges.forEach((edge) => {
          const srcNode = archNodes.find((n) => n.id === edge.source);
          const tgtNode = archNodes.find((n) => n.id === edge.target);
          if (!srcNode || !tgtNode || srcNode.status === "down") return;

          particles.push({
            x: (srcNode.x ?? 0) * 880 + 150,
            y: (srcNode.y ?? 0) * 480 + 55,
            tx: (tgtNode.x ?? 0) * 880 + 30,
            ty: (tgtNode.y ?? 0) * 480 + 55,
            progress: 0,
            speed: 0.009 + Math.random() * 0.008,
            color: getParticleColor(edge.source),
            size: incomingRps > 10000 ? 3.5 : 2.5,
          });
        });
        lastSpawn = time;
      }

      // Update & render packet particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.progress += p.speed;
        if (p.progress >= 1) {
          particles.splice(i, 1);
          continue;
        }

        const cx = p.x + (p.tx - p.x) * p.progress;
        const cy = p.y + (p.ty - p.y) * p.progress;
        const alpha =
          p.progress < 0.1
            ? p.progress * 10
            : p.progress > 0.85
            ? (1 - p.progress) * 6.6
            : 1;

        // Packet core
        ctx.beginPath();
        ctx.arc(cx, cy, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(alpha, 0) * 0.9;
        ctx.fill();

        // Neon photon halo
        ctx.beginPath();
        ctx.arc(cx, cy, p.size * 2.5, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(alpha, 0) * 0.25;
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      animFrameRef.current = requestAnimationFrame(animate);
    }

    animFrameRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [archNodes, archEdges, incomingRps, metrics]);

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
        onNodeClick={handleNodeClick}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.2}
        maxZoom={1.8}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.5} color="#222235" />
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
          maskColor="rgba(10, 10, 15, 0.8)"
          className="!bg-[#121224] !border !border-white/10 !rounded-xl !shadow-xl"
          position="bottom-right"
        />
      </ReactFlow>

      {/* 60 FPS Particle Physics Canvas Overlay */}
      <canvas
        ref={canvasOverlayRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{ zIndex: 5, width: "100%", height: "100%" }}
      />

      {/* Live System Telemetry HUD Bar */}
      <div className="absolute top-4 left-4 z-10 flex items-center gap-3">
        <div className="glass-card px-3.5 py-1.5 flex items-center gap-2.5 bg-[#0F0F1A]/85 backdrop-blur-md border border-white/10 shadow-lg">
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

        <div className="glass-card px-3 py-1.5 flex items-center gap-2 bg-[#0F0F1A]/85 backdrop-blur-md border border-white/10 shadow-lg">
          <Gauge size={13} className="text-[#39FF14]" />
          <span className="text-[10px] font-mono text-gray-400">Little&apos;s Law Engine</span>
          <span className="text-[10px] font-mono font-bold text-[#39FF14]">60 FPS</span>
        </div>
      </div>
    </div>
  );
}
