"use client";

import { useRef, useCallback, useEffect, useState } from "react";
import { theme } from "@/lib/theme";
import { Mic, MicOff, AudioLines, Flame, ShieldAlert, RotateCcw, TrendingDown } from "lucide-react";

interface AmbientVoiceBarProps {
  onVoiceChunk: (blob: Blob, transcript?: string) => void;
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
  const recognitionRef = useRef<any>(null);
  const [detectedAction, setDetectedAction] = useState<string | null>(null);
  const [liveSpeech, setLiveSpeech] = useState<string>("");

  // Detect action keywords in transcript or live speech
  useEffect(() => {
    const text = (liveSpeech || transcript || "").toLowerCase();
    if (!text) {
      setDetectedAction(null);
      return;
    }
    if (
      text.includes("reduce") ||
      text.includes("decrease") ||
      text.includes("lower") ||
      text.includes("down") ||
      text.includes("normal") ||
      text.includes("2000") ||
      text.includes("baseline") ||
      text.includes("recover") ||
      text.includes("calm")
    ) {
      setDetectedAction("Traffic Reduced (2,000 RPS Baseline)");
    } else if (
      text.includes("spike") ||
      text.includes("surge") ||
      text.includes("20000") ||
      text.includes("black friday") ||
      text.includes("10x")
    ) {
      setDetectedAction("10× Traffic Surge (20,000 RPS)");
    } else if (
      text.includes("redis") ||
      text.includes("circuit") ||
      text.includes("breaker") ||
      text.includes("remediat") ||
      text.includes("cache")
    ) {
      setDetectedAction("Remediation: Redis Circuit Breaker");
    } else if (text.includes("kill") || text.includes("fail")) {
      setDetectedAction("Node Failure Injection");
    } else if (text.includes("scale") || text.includes("replica")) {
      setDetectedAction("Auto-Scale Replicas");
    } else {
      setDetectedAction("Ambient Stage Directive");
    }
  }, [transcript, liveSpeech]);

  const startRecording = useCallback(async () => {
    let capturedTranscript = "";

    // 1. Browser Native Speech Recognition (WebKit / Chromium / Safari)
    if (typeof window !== "undefined") {
      const SpeechRec =
        (window as unknown as { SpeechRecognition: any }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition: any }).webkitSpeechRecognition;

      if (SpeechRec) {
        try {
          const rec = new SpeechRec();
          rec.continuous = true;
          rec.interimResults = true;
          rec.lang = "en-US";

          rec.onresult = (event: any) => {
            let combined = "";
            for (let i = 0; i < event.results.length; i++) {
              combined += event.results[i][0].transcript;
            }
            const clean = combined.trim();
            if (clean) {
              setLiveSpeech(clean);
              capturedTranscript = clean;
              const lower = clean.toLowerCase();
              if (
                lower.includes("reduce") ||
                lower.includes("decrease") ||
                lower.includes("lower") ||
                lower.includes("down") ||
                lower.includes("normal") ||
                lower.includes("2000") ||
                lower.includes("baseline") ||
                lower.includes("recover") ||
                lower.includes("calm")
              ) {
                onQuickCommand?.("reduce");
              } else if (
                lower.includes("spike") ||
                lower.includes("surge") ||
                lower.includes("black friday") ||
                lower.includes("10x") ||
                lower.includes("heavy")
              ) {
                onQuickCommand?.("spike");
              } else if (
                lower.includes("redis") ||
                lower.includes("circuit") ||
                lower.includes("breaker") ||
                lower.includes("cache")
              ) {
                onQuickCommand?.("remediate");
              }
            }
          };

          rec.onerror = (e: any) => {
            console.warn("Speech recognition error:", e);
          };

          rec.start();
          recognitionRef.current = rec;
        } catch (err) {
          console.warn("SpeechRecognition init failed:", err);
        }
      }
    }

    // 2. Hardware Audio Stream & Analyser
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const audioCtx = new (
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      )();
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
        if (e.data.size > 0) onVoiceChunk(e.data, capturedTranscript || liveSpeech);
      };

      recorder.start(3000);
      mediaRecorderRef.current = recorder;
      onToggleRecording();
    } catch (err) {
      console.warn("Microphone not available, using simulated speech mode:", err);
      onToggleRecording();
    }
  }, [onVoiceChunk, onToggleRecording, onQuickCommand, liveSpeech]);

  const stopRecording = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }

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
          gradient.addColorStop(0, "rgba(91, 91, 214, 0.35)");
          gradient.addColorStop(1, theme.violet);
          ctx.fillStyle = gradient;
          ctx.fillRect(x, h - barHeight, barWidth - 1.5, barHeight);
        }
      } else if (isRecording) {
        phase += 0.08;
        ctx.strokeStyle = theme.accent;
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

  const activeDisplayText = liveSpeech || transcript;

  return (
    <div className="glass-card mx-3 my-2 px-4 py-2.5 flex items-center justify-between gap-4 border border-line shadow-card bg-panel backdrop-blur-xl">
      {/* Mic trigger & status */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          onClick={isRecording ? stopRecording : startRecording}
          className={`relative flex items-center justify-center w-10 h-10 rounded-full transition-all duration-300 ${
            isRecording
              ? "bg-bad text-white animate-pulse"
              : "bg-accent/15 text-accent border border-accent/40 hover:bg-accent/25"
          }`}
          title={isRecording ? "Stop voice streaming" : "Start live voice stream (Muse Voice Transcribe 1.0)"}
        >
          {isRecording ? <MicOff size={18} /> : <Mic size={18} />}
          {isRecording && (
            <span className="absolute -inset-1 rounded-full border border-bad animate-ping opacity-75" />
          )}
        </button>

        {/* Waveform Canvas */}
        <div className="w-24 h-7 rounded-md overflow-hidden bg-subtle border border-line flex items-center justify-center">
          {isRecording ? (
            <canvas ref={waveCanvasRef} className="w-full h-full" />
          ) : (
            <AudioLines size={14} className="text-ink-3 opacity-60" />
          )}
        </div>
      </div>

      {/* Streaming transcript display */}
      <div className="flex-1 min-w-0 px-2">
        {activeDisplayText ? (
          <div className="flex items-center gap-2 animate-fade-in">
            <span className="text-accent text-xs font-bold shrink-0">
              MUSE-VOICE ▸
            </span>
            <p className="text-xs text-ink truncate">
              &ldquo;{activeDisplayText}&rdquo;
            </p>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-ink-3 text-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-line-strong animate-pulse" />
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
          <div className="px-3 py-1 rounded-full text-[11px] font-semibold bg-violet/15 text-violet border border-violet/40 animate-fade-in flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-violet animate-ping" />
            {detectedAction}
          </div>
        ) : null}

        {/* Quick Voice Simulation Buttons */}
        <div className="flex items-center gap-1.5 pl-2 border-l border-line">
          <button
            onClick={() => onQuickCommand?.("reduce")}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] text-accent bg-accent/10 hover:bg-accent/20 border border-accent/30 transition-all font-semibold"
            title="Spoken directive: 'Reduce the traffic back down to 2,000 RPS!'"
          >
            <TrendingDown size={12} />
            Voice: Reduce Traffic
          </button>
          <button
            onClick={() => onQuickCommand?.("spike")}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] text-warn bg-warn/10 hover:bg-warn/20 border border-warn/30 transition-all"
            title="Simulate spoken prompt: 'Simulate a 10x Black Friday traffic spike!'"
          >
            <Flame size={12} />
            Voice: Spike 10x
          </button>
          <button
            onClick={() => onQuickCommand?.("remediate")}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] text-ok bg-ok/10 hover:bg-ok/20 border border-ok/30 transition-all"
            title="Simulate spoken prompt: 'Add a Redis Circuit Breaker to relieve the User DB!'"
          >
            <ShieldAlert size={12} />
            Voice: Add Redis
          </button>
          <button
            onClick={() => onQuickCommand?.("reset")}
            className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-ink-2 bg-subtle hover:bg-line border border-line transition-all"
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
