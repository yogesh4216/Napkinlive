"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import { Camera, Upload, Video, VideoOff } from "lucide-react";

interface WebcamSketchPaneProps {
  onCapture: (blob: Blob) => void;
  samMasks?: unknown;
  isActive: boolean;
}

export default function WebcamSketchPane({
  onCapture,
  samMasks,
  isActive,
}: WebcamSketchPaneProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [hasCamera, setHasCamera] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [lastCapture, setLastCapture] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: 1280, height: 720 },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        streamRef.current = stream;
        setCameraActive(true);
        setHasCamera(true);
      }
    } catch {
      setHasCamera(false);
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const captureFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0);
    setLastCapture(canvas.toDataURL("image/jpeg", 0.85));

    canvas.toBlob(
      (blob) => {
        if (blob) onCapture(blob);
      },
      "image/jpeg",
      0.85
    );
  }, [onCapture]);

  const handleFileUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      setLastCapture(url);
      onCapture(file);
    },
    [onCapture]
  );

  // Auto-capture every 3s when active
  useEffect(() => {
    if (!isActive || !cameraActive) return;
    const interval = setInterval(captureFrame, 3000);
    return () => clearInterval(interval);
  }, [isActive, cameraActive, captureFrame]);

  return (
    <div className="flex flex-col h-full glass-card p-3 gap-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Camera size={16} className="text-cyber-cyan" />
          <span className="text-sm font-semibold">Sketch Capture</span>
        </div>
        {cameraActive && isActive && (
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-node-down animate-pulse" />
            <span className="text-[10px] text-node-down font-medium uppercase tracking-wider">
              Live
            </span>
          </div>
        )}
      </div>

      {/* Video / Placeholder */}
      <div className="relative flex-1 rounded-lg overflow-hidden bg-obsidian border border-white/5 min-h-[200px]">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-cover ${
            cameraActive ? "block" : "hidden"
          }`}
        />
        <canvas ref={canvasRef} className="hidden" />

        {!cameraActive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-gray-500">
            {lastCapture ? (
              <img
                src={lastCapture}
                alt="Last capture"
                className="absolute inset-0 w-full h-full object-contain opacity-60"
              />
            ) : (
              <>
                <Camera size={48} className="opacity-30" />
                <p className="text-xs text-center px-4">
                  Start camera or upload a sketch image
                </p>
              </>
            )}
          </div>
        )}

        {/* SAM mask overlay placeholder */}
        {samMasks != null && (
          <div className="absolute top-2 right-2 px-2 py-1 rounded text-[10px] font-mono bg-cyber-cyan/20 text-cyber-cyan border border-cyber-cyan/30">
            SAM-3.1 MASKS ACTIVE
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="flex gap-2">
        <button
          onClick={cameraActive ? stopCamera : startCamera}
          className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
            cameraActive
              ? "bg-node-down/20 text-node-down border border-node-down/30 hover:bg-node-down/30"
              : "bg-cyber-cyan/20 text-cyber-cyan border border-cyber-cyan/30 hover:bg-cyber-cyan/30"
          }`}
        >
          {cameraActive ? <VideoOff size={14} /> : <Video size={14} />}
          {cameraActive ? "Stop Camera" : "Start Camera"}
        </button>

        {cameraActive && (
          <button
            onClick={captureFrame}
            className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-cyber-magenta/20 text-cyber-magenta border border-cyber-magenta/30 hover:bg-cyber-magenta/30 transition-all"
          >
            <Camera size={14} />
            Capture
          </button>
        )}

        {!cameraActive && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-glass-light text-gray-300 border border-white/10 hover:bg-white/10 transition-all"
            >
              <Upload size={14} />
              Upload
            </button>
          </>
        )}
      </div>
    </div>
  );
}
