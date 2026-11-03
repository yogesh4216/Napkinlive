"use client";

import { useRef, useCallback, useEffect, useState } from "react";
import { Mic, MicOff, AudioLines } from "lucide-react";

interface AmbientVoiceBarProps {
  onVoiceChunk: (blob: Blob) => void;
  transcript: string;
  isRecording: boolean;
  onToggleRecording: () => void;
}

export default function AmbientVoiceBar({
  onVoiceChunk,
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
    if (!transcript) return;
    const lower = transcript.toLowerCase();
    if (lower.includes("spike") || lower.includes("traffic"))
      setDetectedAction("Spike Traffic");
    else if (lower.includes("kill") || lower.includes("down") || lower.includes("fail"))
      setDetectedAction("Kill Node");
    else if (lower.includes("redis") || lower.includes("cache") || lower.includes("circuit"))
      setDetectedAction("Add Cache");
    else if (lower.includes("scale") || lower.includes("replica"))
      setDetectedAction("Scale Up");
    else setDetectedAction(null);
  }, [transcript]);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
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

      // Record in 3-second chunks
      recorder.start(3000);
      mediaRecorderRef.current = recorder;
      onToggleRecording();
    } catch (err) {
      console.error("Microphone access denied:", err);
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
    const analyser = analyserRef.current;
    if (!canvas || !analyser || !isRecording) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    function draw() {
      if (!canvas || !ctx || !analyser) return;
      animFrameRef.current = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(dataArray);

      canvas.width = canvas.clientWidth * window.devicePixelRatio;
      canvas.height = canvas.clientHeight * window.devicePixelRatio;
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);

      const barWidth = w / bufferLength;
      for (let i = 0; i < bufferLength; i++) {
        const barHeight = (dataArray[i] / 255) * h * 0.8;
        const x = i * barWidth;
        const gradient = ctx.createLinearGradient(0, h, 0, h - barHeight);
        gradient.addColorStop(0, "rgba(0, 240, 255, 0.3)");
        gradient.addColorStop(1, "rgba(0, 240, 255, 0.8)");
        ctx.fillStyle = gradient;
        ctx.fillRect(x, h - barHeight, barWidth - 1, barHeight);
      }
    }

    draw();
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [isRecording]);

  return (
    <div className="glass-card px-4 py-3 flex items-center gap-4">
      {/* Record button */}
      <button
        onClick={isRecording ? stopRecording : startRecording}
        className={`flex items-center justify-center w-10 h-10 rounded-full transition-all ${
          isRecording
            ? "bg-node-down/30 text-node-down border-2 border-node-down animate-pulse"
            : "bg-cyber-cyan/20 text-cyber-cyan border-2 border-cyber-cyan/40 hover:bg-cyber-cyan/30"
        }`}
      >
        {isRecording ? <MicOff size={18} /> : <Mic size={18} />}
      </button>

      {/* Waveform */}
      <div className="w-32 h-8 rounded overflow-hidden bg-obsidian/50">
        {isRecording ? (
          <canvas ref={waveCanvasRef} className="w-full h-full" />
        ) : (
          <div className="flex items-center justify-center h-full">
            <AudioLines size={14} className="text-gray-600" />
          </div>
        )}
      </div>

      {/* Transcript */}
      <div className="flex-1 min-w-0">
        {transcript ? (
          <p className="text-sm text-gray-300 truncate animate-fade-in">
            <span className="text-cyber-cyan mr-1">▸</span>
            {transcript}
          </p>
        ) : (
          <p className="text-xs text-gray-600 italic">
            {isRecording ? "Listening..." : "Click mic to start voice control"}
          </p>
        )}
      </div>

      {/* Action pill */}
      {detectedAction && (
        <div className="flex-shrink-0 px-3 py-1 rounded-full text-[11px] font-semibold bg-cyber-magenta/20 text-cyber-magenta border border-cyber-magenta/30 animate-fade-in">
          ⚡ {detectedAction}
        </div>
      )}
    </div>
  );
}

