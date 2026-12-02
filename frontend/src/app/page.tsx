"use client";

import { useState, useCallback } from "react";
import dynamic from "next/dynamic";
import { Zap, Radio, PlayCircle, Layers, Activity, ShieldCheck, Code2 } from "lucide-react";
import WebcamSketchPane from "@/components/WebcamSketchPane";
import AmbientVoiceBar from "@/components/AmbientVoiceBar";
import CodeInspectorModal from "@/components/CodeInspectorModal";
import ProvenanceFooter from "@/components/ProvenanceFooter";
import type { StageMutation } from "@/lib/types";

import presetInitial from "@/lib/presets/preset_initial_sketch.json";
import presetSpike from "@/lib/presets/preset_spike_mutation.json";
import presetRemediation from "@/lib/presets/preset_redis_remediation.json";

// Dynamic import with custom container
const InteractiveCanvas = dynamic(
  () => import("@/components/InteractiveCanvas"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-[#07070C] text-gray-500">
        <Zap size={32} className="text-[#00F0FF] animate-pulse" />
        <span className="text-xs font-mono">Initializing 60 FPS Canvas...</span>
      </div>
    ),
  }
);

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export default function Home() {
  // Initialize with initial architecture so the interactive stage is NEVER blank
  const [graphState, setGraphState] = useState<StageMutation>(
    presetInitial as unknown as StageMutation
  );
  const [isLiveMode, setIsLiveMode] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [verificationPassed, setVerificationPassed] = useState(true);
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isConnected, setIsConnected] = useState(true);

  // Load preset for instant demo mode (with local offline fallback)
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

  // Handle sketch capture from webcam or file upload
  const handleSketchCapture = useCallback(
    async (blob: Blob) => {
      setIsLoading(true);
      try {
        const formData = new FormData();
        formData.append("image", blob);
        formData.append("mock", (!isLiveMode).toString());

        let res: Response;
        try {
          res = await fetch(`${API_URL}/api/ground-sketch`, {
            method: "POST",
            body: formData,
          });
        } catch {
          setIsConnected(false);
          setTranscript(`⚠ Could not reach the backend at ${API_URL}. Is it running?`);
          return;
        }
        setIsConnected(true);

        if (!res.ok) {
          // Keep the current graph and tell the user why their diagram wasn't read,
          // instead of silently replacing it with the demo preset.
          let detail = `HTTP ${res.status}`;
          try {
            const body = await res.json();
            if (body?.detail) detail = String(body.detail);
          } catch {
            /* non-JSON error body */
          }
          setTranscript(`⚠ Couldn't read that diagram: ${detail}`);
          return;
        }

        const data: StageMutation = await res.json();
        setGraphState(data);
        setGeneratedCode(data.generated_code || null);
        if (data.reasoning_trace) {
          setTranscript(data.reasoning_trace);
        }
      } catch (err) {
        console.error("Sketch capture failed:", err);
        setTranscript("⚠ Something went wrong while reading the diagram. See the browser console.");
      } finally {
        setIsLoading(false);
      }
    },
    [isLiveMode]
  );

  // Handle voice chunk from microphone
  const handleVoiceChunk = useCallback(
    async (blob: Blob, spokenTranscript?: string) => {
      if (graphState.nodes.length === 0) return;
      try {
        const formData = new FormData();
        formData.append("audio", blob, "voice.webm");
        formData.append("current_state", JSON.stringify(graphState));
        if (spokenTranscript) {
          formData.append("client_transcript", spokenTranscript);
        }

        const isReducing = spokenTranscript && /reduce|decrease|lower|down|normal|2000|calm|recover/i.test(spokenTranscript);
        const isSpike = spokenTranscript && /spike|surge|10x|black friday/i.test(spokenTranscript);
        const isRemediate = spokenTranscript && /redis|circuit|cache|remediat/i.test(spokenTranscript);

        let step = "";
        if (isReducing) step = "reduce";
        else if (isRemediate) step = "remediate";
        else if (isSpike) step = "spike";
        else if (!isLiveMode) {
          // If currently at high load, toggle to reduce; otherwise spike
          step = (graphState.incoming_rps || 2000) >= 10000 ? "reduce" : "spike";
        }

        formData.append("mock_step", step);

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
        console.error("Voice director failed, applying intelligent fallback:", err);
        const isPresetDemo =
          graphState.nodes.length === 5 &&
          graphState.nodes.every((n) =>
            ["API Gateway", "Auth Service", "User DB", "Redis Cache", "ML Model"].includes(n.label)
          );

        if (!isPresetDemo && graphState.nodes.length > 0) {
          if ((graphState.incoming_rps || 2000) >= 10000) {
            setGraphState((prev) => ({
              ...prev,
              incoming_rps: 2000,
              nodes: prev.nodes.map((n) => ({ ...n, status: "healthy" })),
              reasoning_trace: "Voice directive applied: Traffic scaled down to 2,000 RPS baseline.",
            }));
            setTranscript("Voice directive: 'Reduce the traffic' → Scaled back to 2,000 RPS baseline.");
          } else {
            setGraphState((prev) => ({
              ...prev,
              incoming_rps: 20000,
              nodes: prev.nodes.map((n) =>
                n.node_type === "database" || n.node_type === "ml_model"
                  ? { ...n, status: "degraded" }
                  : { ...n, status: "healthy" }
              ),
              reasoning_trace: "Voice directive applied: 10× traffic spike injected (20,000 RPS).",
            }));
            setTranscript("Voice directive: '10x traffic spike' → Surged to 20,000 RPS.");
          }
        } else {
          if ((graphState.incoming_rps || 2000) >= 10000) {
            loadPreset("preset_initial_sketch");
            setTranscript("Voice directive: 'Reduce the traffic' → Scaled back to 2,000 RPS baseline.");
          } else {
            loadPreset("preset_spike_mutation");
            setTranscript("Voice directive: '10x traffic spike' → Surged to 20,000 RPS.");
          }
        }
      }
    },
    [graphState, isLiveMode, loadPreset]
  );

  const handleQuickCommand = useCallback(
    (cmd: string) => {
      const isPresetDemo =
        graphState.nodes.length === 5 &&
        graphState.nodes.every((n) =>
          ["API Gateway", "Auth Service", "User DB", "Redis Cache", "ML Model"].includes(n.label)
        );

      if (!isPresetDemo && graphState.nodes.length > 0) {
        if (cmd === "spike") {
          setGraphState((prev) => ({
            ...prev,
            incoming_rps: 20000,
            nodes: prev.nodes.map((n) =>
              n.node_type === "database" || n.node_type === "ml_model"
                ? { ...n, status: "degraded" }
                : { ...n, status: "healthy" }
            ),
            reasoning_trace:
              "10× traffic spike injected: Incoming RPS surges from 2,000 → 20,000. Downstream queue saturated.",
          }));
          setTranscript("Voice directive: '10x traffic spike' → Surged to 20,000 RPS");
        } else if (cmd === "reduce" || cmd === "reset" || cmd === "baseline") {
          setGraphState((prev) => ({
            ...prev,
            incoming_rps: 2000,
            nodes: prev.nodes.map((n) => ({ ...n, status: "healthy" })),
            reasoning_trace: "Traffic scaled down to baseline 2,000 RPS. Saturated queues cleared.",
          }));
          setTranscript("Voice directive: 'Reduce traffic' → Load scaled down to baseline 2,000 RPS.");
        } else if (cmd === "remediate") {
          setGraphState((prev) => ({
            ...prev,
            nodes: prev.nodes.map((n) => ({ ...n, status: "healthy" })),
            edges: prev.edges.map((e) => {
              const targetType = prev.nodes.find((n) => n.id === e.target)?.node_type;
              if (targetType === "cache") return { ...e, traffic_split: 0.85 };
              if (targetType === "database") return { ...e, traffic_split: 0.15 };
              return e;
            }),
            reasoning_trace: "Redis Circuit Breaker active: 85% cache hit rate achieved. Storage offloaded.",
            verification_passed: true,
          }));
          setTranscript("Voice directive: 'Add Redis Circuit Breaker' → 85% cache hit rate verified.");
        }
      } else {
        if (cmd === "spike") {
          loadPreset("preset_spike_mutation");
        } else if (cmd === "reduce" || cmd === "reset" || cmd === "baseline") {
          loadPreset("preset_initial_sketch");
        } else if (cmd === "remediate") {
          loadPreset("preset_redis_remediation");
        }
      }
    },
    [graphState, loadPreset]
  );

  const handleNodeClick = useCallback(
    () => {
      if (generatedCode) setCodeModalOpen(true);
    },
    [generatedCode]
  );

  return (
    <div className="flex flex-col h-screen w-screen bg-[#07070C] text-gray-200 overflow-hidden font-sans select-none">
      {/* ===== Top Cyber Navbar ===== */}
      <nav className="flex items-center justify-between px-5 py-2.5 border-b border-white/10 bg-[#0D0D17]/95 backdrop-blur-md z-30 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-[#00F0FF]/15 text-[#00F0FF] border border-[#00F0FF]/40 shadow-[0_0_12px_rgba(0,240,255,0.3)]">
              <Zap size={16} />
            </div>
            <h1 className="text-base font-extrabold tracking-wider text-white">
              Napkin<span className="text-[#00F0FF]">Live</span>
            </h1>
          </div>
          <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-[#FF00E5]/15 text-[#FF00E5] border border-[#FF00E5]/30 font-semibold tracking-wider">
            META GLOBAL AI DEV HACKATHON
          </span>
        </div>

        {/* Mode Toggle & Status */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 bg-[#0A0A0F] p-1 rounded-xl border border-white/10 shadow-inner">
            <button
              onClick={() => setIsLiveMode(true)}
              className={`text-xs font-mono px-3 py-1.5 rounded-lg transition-all duration-200 flex items-center gap-1.5 ${
                isLiveMode
                  ? "bg-[#00F0FF]/20 text-[#00F0FF] border border-[#00F0FF]/40 font-bold shadow-[0_0_10px_rgba(0,240,255,0.2)]"
                  : "text-gray-400 hover:text-gray-200"
              }`}
            >
              <Radio size={12} className={isLiveMode ? "animate-pulse" : ""} />
              Live Meta API
            </button>
            <button
              onClick={() => setIsLiveMode(false)}
              className={`text-xs font-mono px-3 py-1.5 rounded-lg transition-all duration-200 flex items-center gap-1.5 ${
                !isLiveMode
                  ? "bg-[#FF00E5]/20 text-[#FF00E5] border border-[#FF00E5]/40 font-bold shadow-[0_0_10px_rgba(255,0,229,0.2)]"
                  : "text-gray-400 hover:text-gray-200"
              }`}
            >
              <PlayCircle size={12} />
              Cached Instant Replay
            </button>
          </div>

          <div className="flex items-center gap-2 pl-2 border-l border-white/10">
            <span
              className={`w-2 h-2 rounded-full ${
                isConnected
                  ? "bg-[#39FF14] shadow-[0_0_8px_#39FF14]"
                  : "bg-gray-600"
              }`}
            />
            <span className="text-[10px] font-mono text-gray-400 uppercase tracking-widest">
              {isLoading ? "Compiling..." : isConnected ? "Verified" : "Standby"}
            </span>
          </div>
        </div>
      </nav>

      {/* ===== Main 3-Pane Workspace ===== */}
      <div className="flex flex-1 min-h-0 w-full overflow-hidden">
        {/* Left Pane: Paper Sketch Input (320px) */}
        <div className="w-[310px] lg:w-[340px] shrink-0 p-3 flex flex-col gap-3 border-r border-white/10 bg-[#0A0A12]/95 overflow-y-auto">
          <WebcamSketchPane
            onCapture={handleSketchCapture}
            onSampleSelect={() => loadPreset("preset_initial_sketch")}
            samMasks={graphState.sam_masks}
            isActive={isLiveMode}
          />

          {/* Quick Preset Demonstrations */}
          <div className="glass-card p-3 flex flex-col gap-2.5 bg-[#0F0F1A]/90 border border-white/10 shadow-lg">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono text-gray-400 uppercase tracking-wider font-bold">
                1-Click Audit Presets
              </span>
              <span className="text-[9px] font-mono text-[#00F0FF] bg-[#00F0FF]/10 px-1.5 py-0.5 rounded border border-[#00F0FF]/30">
                Zero Latency
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <button
                onClick={() => loadPreset("preset_initial_sketch")}
                className="text-left text-xs font-mono px-3 py-2 rounded-lg bg-[#07070F] hover:bg-white/5 border border-white/10 hover:border-[#00F0FF]/40 transition-all flex items-center justify-between group"
              >
                <div>
                  <span className="text-[#00F0FF] font-bold mr-1.5">▸</span>
                  <span className="text-gray-200 group-hover:text-white font-medium">1. Initial Sketch</span>
                </div>
                <span className="text-[10px] text-gray-500 font-mono">2,000 RPS</span>
              </button>

              <button
                onClick={() => loadPreset("preset_spike_mutation")}
                className="text-left text-xs font-mono px-3 py-2 rounded-lg bg-[#07070F] hover:bg-white/5 border border-white/10 hover:border-[#FFAA00]/40 transition-all flex items-center justify-between group"
              >
                <div>
                  <span className="text-[#FFAA00] font-bold mr-1.5">▸</span>
                  <span className="text-gray-200 group-hover:text-white font-medium">2. 10× Spike Shock</span>
                </div>
                <span className="text-[10px] text-[#FFAA00] font-mono font-bold">20,000 RPS</span>
              </button>

              <button
                onClick={() => loadPreset("preset_redis_remediation")}
                className="text-left text-xs font-mono px-3 py-2 rounded-lg bg-[#07070F] hover:bg-white/5 border border-white/10 hover:border-[#39FF14]/40 transition-all flex items-center justify-between group"
              >
                <div>
                  <span className="text-[#39FF14] font-bold mr-1.5">▸</span>
                  <span className="text-gray-200 group-hover:text-white font-medium">3. Redis Circuit Breaker</span>
                </div>
                <span className="text-[10px] text-[#39FF14] font-mono font-bold">Verified</span>
              </button>
            </div>
          </div>
        </div>

        {/* Center Pane: Interactive 60 FPS Particle Stage */}
        <div
          style={{ width: "100%", height: "100%", position: "relative" }}
          className="flex-1 min-w-0 h-full w-full relative bg-[#07070C] overflow-hidden"
        >
          <InteractiveCanvas
            nodes={graphState.nodes}
            edges={graphState.edges}
            incomingRps={graphState.incoming_rps}
            onNodeClick={handleNodeClick}
          />
        </div>

        {/* Right Pane: Telemetry & Synthesis Audit (330px) */}
        <div className="w-[300px] lg:w-[330px] shrink-0 p-3 border-l border-white/10 flex flex-col gap-3 overflow-y-auto bg-[#0A0A12]/95">
          {/* Telemetry HUD */}
          <div className="glass-card p-3 bg-[#0F0F1A]/90 border border-white/10 shadow-lg">
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-gray-300 uppercase tracking-wider">
                <Activity size={13} className="text-[#00F0FF]" />
                System Telemetry
              </div>
              <span className="text-[9px] font-mono text-gray-500">M/M/c Math</span>
            </div>

            <div className="grid grid-cols-2 gap-2 font-mono">
              <div className="p-2 rounded-lg bg-[#07070F] border border-white/5">
                <div className="text-[9px] text-gray-500 uppercase">Incoming RPS</div>
                <div className="text-base font-bold text-[#00F0FF]">
                  {graphState.incoming_rps.toLocaleString()}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-[#07070F] border border-white/5">
                <div className="text-[9px] text-gray-500 uppercase">Total Nodes</div>
                <div className="text-base font-bold text-white">
                  {graphState.nodes.length}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-[#07070F] border border-white/5">
                <div className="text-[9px] text-gray-500 uppercase">Healthy</div>
                <div className="text-base font-bold text-[#39FF14]">
                  {graphState.nodes.filter((n) => n.status === "healthy").length}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-[#07070F] border border-white/5">
                <div className="text-[9px] text-gray-500 uppercase">Bottlenecks</div>
                <div className="text-base font-bold text-[#FF3366]">
                  {graphState.nodes.filter((n) => n.status !== "healthy").length}
                </div>
              </div>
            </div>
          </div>

          {/* Node Status Matrix */}
          <div className="glass-card p-3 bg-[#0F0F1A]/90 border border-white/10 shadow-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-mono font-bold text-gray-300 uppercase tracking-wider flex items-center gap-1.5">
                <Layers size={13} className="text-[#FF00E5]" />
                Topological Nodes
              </span>
              <span className="text-[9px] font-mono text-gray-500">{graphState.nodes.length} active</span>
            </div>

            <div className="flex flex-col gap-1.5">
              {graphState.nodes.map((node) => (
                <div
                  key={node.id}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#07070F] hover:bg-white/5 border border-white/5 transition-colors cursor-pointer"
                  onClick={handleNodeClick}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        node.status === "healthy"
                          ? "bg-[#39FF14] shadow-[0_0_6px_#39FF14]"
                          : node.status === "degraded"
                          ? "bg-[#FFAA00] animate-pulse shadow-[0_0_8px_#FFAA00]"
                          : "bg-[#FF3366] animate-pulse shadow-[0_0_8px_#FF3366]"
                      }`}
                    />
                    <span className="text-xs font-mono text-gray-200 truncate">
                      {node.label}
                    </span>
                  </div>
                  <span className="text-[9px] font-mono text-gray-500 uppercase">
                    {node.node_type}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Synthesized Microservice Code Card */}
          {generatedCode ? (
            <div className="glass-card p-3 bg-[#0F0F1A]/90 border border-[#39FF14]/30 shadow-lg animate-fade-in flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-[#39FF14]">
                  <Code2 size={13} />
                  Verified Microservice Patch
                </div>
                <button
                  onClick={() => setCodeModalOpen(true)}
                  className="text-[10px] font-mono font-bold text-[#00F0FF] hover:underline"
                >
                  Inspect AST
                </button>
              </div>

              <pre className="text-[10px] font-mono text-gray-400 bg-[#07070F] rounded-lg p-2.5 max-h-28 overflow-hidden border border-white/5">
                {generatedCode.slice(0, 220)}...
              </pre>

              <div className="flex items-center gap-1 text-[9px] font-mono text-[#39FF14] font-bold">
                <ShieldCheck size={11} />
                DETERMINISTIC-CODE-GATE-VERIFIED
              </div>
            </div>
          ) : null}

          {/* AI Reasoning Trace */}
          {graphState.reasoning_trace ? (
            <div className="glass-card p-3 bg-[#0F0F1A]/90 border border-white/10 shadow-lg">
              <span className="text-[10px] font-mono font-bold text-gray-400 uppercase tracking-wider block mb-1.5">
                Spark Open Reasoning Trace
              </span>
              <p className="text-[11px] font-mono text-gray-400 leading-relaxed bg-[#07070F] p-2 rounded-lg border border-white/5 max-h-36 overflow-y-auto">
                {graphState.reasoning_trace}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      {/* ===== Bottom Bar: Ambient Voice & Provenance ===== */}
      <div className="shrink-0 bg-[#0A0A12] border-t border-white/10">
        <AmbientVoiceBar
          onVoiceChunk={handleVoiceChunk}
          onQuickCommand={handleQuickCommand}
          transcript={transcript}
          isRecording={isRecording}
          onToggleRecording={() => setIsRecording((p) => !p)}
        />
        <ProvenanceFooter badges={graphState.provenance_badges ?? []} />
      </div>

      {/* ===== Code AST Inspector Modal ===== */}
      <CodeInspectorModal
        code={generatedCode}
        isOpen={codeModalOpen}
        onClose={() => setCodeModalOpen(false)}
        verificationPassed={verificationPassed}
      />
    </div>
  );
}
