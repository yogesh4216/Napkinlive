"use client";

import { useState, useCallback, useEffect } from "react";
import dynamic from "next/dynamic";
import { Zap, Radio, PlayCircle } from "lucide-react";
import WebcamSketchPane from "@/components/WebcamSketchPane";
import AmbientVoiceBar from "@/components/AmbientVoiceBar";
import CodeInspectorModal from "@/components/CodeInspectorModal";
import ProvenanceFooter from "@/components/ProvenanceFooter";
import type { ArchNode, ArchEdge, StageMutation } from "@/lib/types";

import presetInitial from "@/lib/presets/preset_initial_sketch.json";
import presetSpike from "@/lib/presets/preset_spike_mutation.json";
import presetRemediation from "@/lib/presets/preset_redis_remediation.json";

// Dynamic import to avoid SSR issues with ReactFlow
const InteractiveCanvas = dynamic(
  () => import("@/components/InteractiveCanvas"),
  { ssr: false }
);

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// Default empty state
const EMPTY_STATE: StageMutation = {
  incoming_rps: 0,
  nodes: [],
  edges: [],
  provenance_badges: [],
};

export default function Home() {
  const [graphState, setGraphState] = useState<StageMutation>(EMPTY_STATE);
  const [isLiveMode, setIsLiveMode] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [verificationPassed, setVerificationPassed] = useState(true);
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isConnected, setIsConnected] = useState(false);

  // Handle sketch capture from webcam
  const handleSketchCapture = useCallback(
    async (blob: Blob) => {
      setIsLoading(true);
      try {
        const formData = new FormData();
        formData.append("image", blob);
        formData.append("mock", (!isLiveMode).toString());

        const res = await fetch(`${API_URL}/api/ground-sketch`, {
          method: "POST",
          body: formData,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data: StageMutation = await res.json();
        setGraphState(data);
        setIsConnected(true);
        if (data.provenance_badges)
          setGraphState((prev) => ({
            ...prev,
            provenance_badges: data.provenance_badges,
          }));
      } catch (err) {
        console.error("Sketch capture failed:", err);
      } finally {
        setIsLoading(false);
      }
    },
    [isLiveMode]
  );

  // Handle voice chunk from microphone
  const handleVoiceChunk = useCallback(
    async (blob: Blob) => {
      if (graphState.nodes.length === 0) return;
      try {
        const formData = new FormData();
        formData.append("audio", blob, "voice.webm");
        formData.append("current_state", JSON.stringify(graphState));
        formData.append("mock_step", isLiveMode ? "" : "spike");

        const res = await fetch(`${API_URL}/api/voice-director`, {
          method: "POST",
          body: formData,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data: StageMutation = await res.json();
        setGraphState(data);
        if (data.transcript) setTranscript(data.transcript);
        if (data.generated_code) {
          setGeneratedCode(data.generated_code);
          setVerificationPassed(data.verification_passed ?? true);
        }
      } catch (err) {
        console.error("Voice director failed:", err);
      }
    },
    [graphState, isLiveMode]
  );

  // Load preset for demo mode (with local fallback if backend offline)
  const loadPreset = useCallback(
    async (name: string) => {
      setIsLoading(true);
      try {
        let data: StageMutation;
        try {
          const res = await fetch(`${API_URL}/api/presets/${name}`);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          data = await res.json();
          setIsConnected(true);
        } catch {
          // Instant zero-latency fallback using bundled presets
          if (name === "preset_initial_sketch") {
            data = presetInitial as unknown as StageMutation;
          } else if (name === "preset_spike_mutation") {
            data = presetSpike as unknown as StageMutation;
          } else if (name === "preset_redis_remediation") {
            data = presetRemediation as unknown as StageMutation;
          } else {
            throw new Error(`Unknown preset ${name}`);
          }
          setIsConnected(true);
        }
        setGraphState(data);
        setTranscript(data.transcript || "");
        setGeneratedCode(data.generated_code || null);
        setVerificationPassed(data.verification_passed ?? true);
      } catch (err) {
        console.error("Preset load failed:", err);
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  // Auto-load initial architecture preset on launch for instant interactive demo
  useEffect(() => {
    loadPreset("preset_initial_sketch");
  }, [loadPreset]);

  const handleNodeClick = useCallback(
    (nodeId: string) => {
      if (generatedCode) setCodeModalOpen(true);
    },
    [generatedCode]
  );

  return (
    <div className="flex flex-col h-screen bg-obsidian overflow-hidden">
      {/* ===== Top Navbar ===== */}
      <nav className="flex items-center justify-between px-5 py-3 border-b border-white/5 bg-glass/50 backdrop-blur-md z-30 flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Zap size={20} className="text-cyber-cyan" />
            <h1 className="text-lg font-bold text-white tracking-tight">
              Napkin<span className="text-cyber-cyan">Live</span>
            </h1>
          </div>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyber-magenta/20 text-cyber-magenta border border-cyber-magenta/30 font-medium">
            META AI HACKATHON
          </span>
        </div>

        {/* Mode Toggle */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 glass-card px-3 py-1.5">
            <button
              onClick={() => setIsLiveMode(true)}
              className={`text-xs px-3 py-1 rounded-md transition-all ${
                isLiveMode
                  ? "bg-cyber-cyan/20 text-cyber-cyan font-semibold"
                  : "text-gray-500 hover:text-gray-300"
              }`}
            >
              <span className="flex items-center gap-1">
                <Radio size={10} />
                Live Meta API
              </span>
            </button>
            <button
              onClick={() => setIsLiveMode(false)}
              className={`text-xs px-3 py-1 rounded-md transition-all ${
                !isLiveMode
                  ? "bg-cyber-magenta/20 text-cyber-magenta font-semibold"
                  : "text-gray-500 hover:text-gray-300"
              }`}
            >
              <span className="flex items-center gap-1">
                <PlayCircle size={10} />
                Cached Instant Replay
              </span>
            </button>
          </div>

          {/* Connection status */}
          <div className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                isConnected ? "bg-cyber-green" : "bg-gray-600"
              }`}
            />
            <span className="text-[10px] text-gray-500">
              {isLoading ? "Processing..." : isConnected ? "Connected" : "Idle"}
            </span>
          </div>
        </div>
      </nav>

      {/* ===== Main 3-Pane Workspace ===== */}
      <div className="flex flex-1 min-h-0">
        {/* Left Pane: Webcam */}
        <div className="w-[30%] min-w-[280px] p-3 flex flex-col gap-3 border-r border-white/5">
          <WebcamSketchPane
            onCapture={handleSketchCapture}
            samMasks={graphState.sam_masks}
            isActive={isLiveMode}
          />

          {/* Preset Buttons (Cached mode) */}
          {!isLiveMode && (
            <div className="glass-card p-3 flex flex-col gap-2">
              <span className="text-[10px] text-gray-500 uppercase tracking-wider">
                Demo Presets
              </span>
              <div className="flex flex-col gap-1.5">
                <button
                  onClick={() => loadPreset("preset_initial_sketch")}
                  className="text-left text-xs px-3 py-2 rounded-lg bg-obsidian/50 hover:bg-white/5 border border-white/5 transition-colors"
                >
                  <span className="text-cyber-cyan">▸</span> Initial Architecture
                  <span className="text-gray-600 ml-1">· 2,000 RPS</span>
                </button>
                <button
                  onClick={() => loadPreset("preset_spike_mutation")}
                  className="text-left text-xs px-3 py-2 rounded-lg bg-obsidian/50 hover:bg-white/5 border border-white/5 transition-colors"
                >
                  <span className="text-node-degraded">▸</span> 10× Traffic Spike
                  <span className="text-gray-600 ml-1">· 20,000 RPS</span>
                </button>
                <button
                  onClick={() => loadPreset("preset_redis_remediation")}
                  className="text-left text-xs px-3 py-2 rounded-lg bg-obsidian/50 hover:bg-white/5 border border-white/5 transition-colors"
                >
                  <span className="text-cyber-green">▸</span> Redis Remediation
                  <span className="text-gray-600 ml-1">· Circuit Breaker</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Center Pane: Interactive Canvas */}
        <div className="flex-1 min-w-0 flex flex-col">
          {graphState.nodes.length > 0 ? (
            <InteractiveCanvas
              nodes={graphState.nodes}
              edges={graphState.edges}
              incomingRps={graphState.incoming_rps}
              onNodeClick={handleNodeClick}
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-4 text-gray-600">
              <Zap size={64} className="opacity-20" />
              <div className="text-center">
                <p className="text-lg font-semibold text-gray-500">
                  No Architecture Loaded
                </p>
                <p className="text-sm mt-1">
                  {isLiveMode
                    ? "Start the camera and sketch on paper to begin"
                    : "Click a preset to load a demo architecture"}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right Pane: Code & Telemetry */}
        <div className="w-[25%] min-w-[240px] p-3 border-l border-white/5 flex flex-col gap-3 overflow-y-auto">
          {/* Telemetry Summary */}
          <div className="glass-card p-3">
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
              System Telemetry
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2 rounded-lg bg-obsidian/50">
                <div className="text-[10px] text-gray-500">Total RPS</div>
                <div className="text-lg font-mono text-cyber-cyan font-bold">
                  {graphState.incoming_rps.toLocaleString()}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-obsidian/50">
                <div className="text-[10px] text-gray-500">Nodes</div>
                <div className="text-lg font-mono text-white font-bold">
                  {graphState.nodes.length}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-obsidian/50">
                <div className="text-[10px] text-gray-500">Healthy</div>
                <div className="text-lg font-mono text-cyber-green font-bold">
                  {graphState.nodes.filter((n) => n.status === "healthy").length}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-obsidian/50">
                <div className="text-[10px] text-gray-500">Issues</div>
                <div className="text-lg font-mono text-node-down font-bold">
                  {
                    graphState.nodes.filter((n) => n.status !== "healthy")
                      .length
                  }
                </div>
              </div>
            </div>
          </div>

          {/* Node List */}
          <div className="glass-card p-3 flex-1">
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
              Node Status
            </h3>
            <div className="flex flex-col gap-1.5">
              {graphState.nodes.map((node) => (
                <div
                  key={node.id}
                  className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-obsidian/40 hover:bg-white/5 transition-colors cursor-pointer"
                  onClick={() => handleNodeClick(node.id)}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      node.status === "healthy"
                        ? "bg-node-healthy"
                        : node.status === "degraded"
                        ? "bg-node-degraded"
                        : "bg-node-down"
                    }`}
                  />
                  <span className="text-xs text-gray-300 flex-1 truncate">
                    {node.label}
                  </span>
                  <span className="text-[10px] text-gray-600 font-mono">
                    {node.node_type}
                  </span>
                </div>
              ))}
              {graphState.nodes.length === 0 && (
                <p className="text-[11px] text-gray-600 italic py-2">
                  No nodes loaded yet
                </p>
              )}
            </div>
          </div>

          {/* Generated Code Preview */}
          {generatedCode && (
            <div className="glass-card p-3">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                  Generated Code
                </h3>
                <button
                  onClick={() => setCodeModalOpen(true)}
                  className="text-[10px] text-cyber-cyan hover:underline"
                >
                  View Full
                </button>
              </div>
              <pre className="text-[10px] font-mono text-gray-500 bg-obsidian/50 rounded-lg p-2 max-h-24 overflow-hidden">
                {generatedCode.slice(0, 200)}...
              </pre>
            </div>
          )}

          {/* Reasoning Trace */}
          {graphState.reasoning_trace && (
            <div className="glass-card p-3">
              <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
                AI Reasoning
              </h3>
              <p className="text-[11px] text-gray-500 leading-relaxed">
                {graphState.reasoning_trace}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ===== Bottom Bar: Voice + Provenance ===== */}
      <div className="border-t border-white/5 flex-shrink-0">
        <AmbientVoiceBar
          onVoiceChunk={handleVoiceChunk}
          transcript={transcript}
          isRecording={isRecording}
          onToggleRecording={() => setIsRecording((p) => !p)}
        />
        <ProvenanceFooter badges={graphState.provenance_badges ?? []} />
      </div>

      {/* ===== Code Modal ===== */}
      <CodeInspectorModal
        code={generatedCode}
        isOpen={codeModalOpen}
        onClose={() => setCodeModalOpen(false)}
        verificationPassed={verificationPassed}
      />
    </div>
  );
}
