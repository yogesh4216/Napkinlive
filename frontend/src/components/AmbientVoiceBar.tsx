"use client";

import { useRef, useCallback, useEffect, useState } from "react";
import { Mic, MicOff, AudioLines, Flame, ShieldAlert, RotateCcw } from "lucide-react";

interface AmbientVoiceBarProps {
  onVoiceChunk: (blob: Blob) => void;
  onQuickCommand?: (command: string) => void;
  transcript: string;
  isRecording: boolean;
  onToggleRecording: () => void;
}

export default function AmbientVoiceBar({
  onVoiceChunk,
  onQuickCommand,
  transcript,
  isRecording,
  onToggleRecording,
}: AmbientVoiceBarProps) {
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement>(null);
  const animFrameRef = useRef<number>(0);
  const [detectedAction, setDetectedAction] = useState<string | null>(null);

  // Detect action keywords in transcript
  useEffect(() => {
    if (!transcript) {
      setDetectedAction(null);
      return;
    }
    const lower = transcript.toLowerCase();
    if (lower.includes("spike") || lower.includes("traffic") || lower.includes("20000"))
      setDetectedAction("10× Traffic Surge Detected");
    else if (lower.includes("kill") || lower.includes("down") || lower.includes("fail"))
      setDetectedAction("Node Failure Injection");
    else if (lower.includes("redis") || lower.includes("circuit") || lower.includes("remediat"))
      setDetectedAction("Remediation: Redis Circuit Breaker");
    else if (lower.includes("scale") || lower.includes("replica"))
      setDetectedAction("Auto-Scale Replicas");
    else
      setDetectedAction("Ambient Stage Directive");
  }, [transcript]);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      analyserRef.current = analyser;

      const recorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : "audio/webm",
      });

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) onVoiceChunk(e.data);
      };

      recorder.start(3000);
      mediaRecorderRef.current = recorder;
      onToggleRecording();
    } catch (err) {
      console.warn("Microphone not available, falling back to simulated voice mode:", err);
      onToggleRecording();
    }
  }, [onVoiceChunk, onToggleRecording]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
    }
    mediaRecorderRef.current = null;
    analyserRef.current = null;
    onToggleRecording();
  }, [onToggleRecording]);

  // Waveform visualization
  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let phase = 0;

    function draw() {
      if (!canvas || !ctx) return;
      animFrameRef.current = requestAnimationFrame(draw);

      canvas.width = canvas.clientWidth * window.devicePixelRatio;
      canvas.height = canvas.clientHeight * window.devicePixelRatio;
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);

      if (isRecording && analyserRef.current) {
        const bufferLength = analyserRef.current.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        analyserRef.current.getByteFrequencyData(dataArray);

        const barWidth = Math.max(w / bufferLength, 3);
        for (let i = 0; i < bufferLength; i++) {
          const barHeight = (dataArray[i] / 255) * h * 0.9;
          const x = i * barWidth;
          const gradient = ctx.createLinearGradient(0, h, 0, h - barHeight);
          gradient.addColorStop(0, "rgba(0, 240, 255, 0.4)");
          gradient.addColorStop(1, "rgba(255, 0, 229, 0.9)");
          ctx.fillStyle = gradient;
          ctx.fillRect(x, h - barHeight, barWidth - 1.5, barHeight);
        }
      } else if (isRecording) {
        // Fallback synthetic wave when recording without hardware audio context
        phase += 0.08;
        ctx.strokeStyle = "#00F0FF";
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = 0; x < w; x += 4) {
          const y = h / 2 + Math.sin(x * 0.1 + phase) * (h * 0.3);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }

    draw();
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [isRecording]);

  return (
    <div className="glass-card mx-3 my-2 px-4 py-2.5 flex items-center justify-between gap-4 border border-white/10 shadow-lg bg-[#0F0F1A]/90 backdrop-blur-xl">
      {/* Mic trigger & status */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          onClick={isRecording ? stopRecording : startRecording}
          className={`relative flex items-center justify-center w-10 h-10 rounded-full transition-all duration-300 ${
            isRecording
              ? "bg-[#FF3366] text-white shadow-[0_0_20px_rgba(255,51,102,0.6)] animate-pulse"
              : "bg-[#00F0FF]/15 text-[#00F0FF] border border-[#00F0FF]/40 hover:bg-[#00F0FF]/25 hover:shadow-[0_0_15px_rgba(0,240,255,0.3)]"
          }`}
          title={isRecording ? "Stop voice streaming" : "Start live voice stream (Muse Voice Transcribe 1.0)"}
        >
          {isRecording ? <MicOff size={18} /> : <Mic size={18} />}
          {isRecording && (
            <span className="absolute -inset-1 rounded-full border border-[#FF3366] animate-ping opacity-75" />
          )}
        </button>

        {/* Waveform Canvas */}
        <div className="w-24 h-7 rounded-md overflow-hidden bg-[#0A0A0F] border border-white/5 flex items-center justify-center">
          {isRecording ? (
            <canvas ref={waveCanvasRef} className="w-full h-full" />
          ) : (
            <AudioLines size={14} className="text-gray-600 opacity-60" />
          )}
        </div>
      </div>

      {/* Streaming transcript display */}
      <div className="flex-1 min-w-0 px-2">
        {transcript ? (
          <div className="flex items-center gap-2 animate-fade-in">
            <span className="text-[#00F0FF] font-mono text-xs font-bold shrink-0">
              MUSE-VOICE ▸
            </span>
            <p className="text-xs text-gray-200 truncate font-mono">
              &ldquo;{transcript}&rdquo;
            </p>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-gray-500 text-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-gray-600 animate-pulse" />
            <span className="italic">
              {isRecording
                ? "Streaming speech to muse-voice-transcribe-1.0..."
                : "Microphone standby — or click quick voice triggers on the right"}
            </span>
          </div>
        )}
      </div>

      {/* Detected action tag or quick-action triggers */}
      <div className="flex items-center gap-2 shrink-0">
        {detectedAction ? (
          <div className="px-3 py-1 rounded-full text-[11px] font-mono font-semibold bg-[#FF00E5]/15 text-[#FF00E5] border border-[#FF00E5]/40 shadow-[0_0_12px_rgba(255,0,229,0.25)] animate-fade-in flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF00E5] animate-ping" />
            {detectedAction}
          </div>
        ) : null}

        {/* Quick Voice Simulation Buttons */}
        <div className="flex items-center gap-1.5 pl-2 border-l border-white/10">
          <button
            onClick={() => onQuickCommand?.("spike")}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono text-[#FFAA00] bg-[#FFAA00]/10 hover:bg-[#FFAA00]/20 border border-[#FFAA00]/30 transition-all"
            title="Simulate spoken prompt: 'Simulate a 10x Black Friday traffic spike!'"
          >
            <Flame size={12} />
            Voice: Spike 10x
          </button>
          <button
            onClick={() => onQuickCommand?.("remediate")}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-mono text-[#39FF14] bg-[#39FF14]/10 hover:bg-[#39FF14]/20 border border-[#39FF14]/30 transition-all"
            title="Simulate spoken prompt: 'Add a Redis Circuit Breaker to relieve the User DB!'"
          >
            <ShieldAlert size={12} />
            Voice: Add Redis
          </button>
          <button
            onClick={() => onQuickCommand?.("reset")}
            className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono text-gray-400 bg-white/5 hover:bg-white/10 border border-white/10 transition-all"
            title="Reset to baseline architecture"
          >
            <RotateCcw size={11} />
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}
