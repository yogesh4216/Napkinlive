"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import { Camera, Upload, Video, VideoOff, Scan, FileImage } from "lucide-react";

interface WebcamSketchPaneProps {
  onCapture: (blob: Blob) => void;
  onSampleSelect?: () => void;
  samMasks?: unknown;
  isActive: boolean;
}

export default function WebcamSketchPane({
  onCapture,
  onSampleSelect,
  samMasks,
  isActive,
}: WebcamSketchPaneProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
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
      }
    } catch (err) {
      console.warn("Camera not accessible:", err);
      setCameraActive(false);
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
    <div className="glass-card flex flex-col h-full p-3.5 gap-3 bg-panel border border-line shadow-card">
      {/* Header */}
      <div className="flex items-center justify-between pb-2 border-b border-line">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-accent/10 text-accent border border-accent/20">
            <Camera size={14} />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-ink">
              Paper Sketch
            </h2>
            <span className="text-[10px] text-ink-2">
              SAM 3.1 Spatial Grounding
            </span>
          </div>
        </div>

        {cameraActive && (
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-bad/20 border border-bad/40">
            <span className="w-1.5 h-1.5 rounded-full bg-bad animate-ping" />
            <span className="text-[10px] text-bad font-bold uppercase tracking-wider">
              Live
            </span>
          </div>
        )}
      </div>

      {/* Video Viewport / Sketch Target */}
      <div className="relative flex-1 min-h-[220px] rounded-xl overflow-hidden bg-subtle border border-line flex flex-col items-center justify-center group">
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

        {/* Viewport Reticle / Grid Overlay */}
        <div className="absolute inset-0 pointer-events-none opacity-20">
          <div className="w-full h-full bg-[radial-gradient(var(--color-accent)_1px,transparent_1px)] [background-size:16px_16px]" />
          <div className="absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 border-accent" />
          <div className="absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 border-accent" />
          <div className="absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 border-accent" />
          <div className="absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 border-accent" />
        </div>

        {!cameraActive && (
          <div className="relative z-10 flex flex-col items-center text-center p-4 gap-3">
            {lastCapture ? (
              <img
                src={lastCapture}
                alt="Captured Sketch"
                className="w-full h-36 object-contain rounded-lg border border-line"
              />
            ) : (
              <>
                <div className="w-12 h-12 rounded-xl bg-subtle border border-line flex items-center justify-center text-ink-2 group-hover:text-accent group-hover:border-accent/30 transition-all">
                  <Scan size={24} />
                </div>
                <div>
                  <p className="text-xs font-medium text-ink">
                    Place paper sketch in frame
                  </p>
                  <p className="text-[11px] text-ink-3 mt-0.5">
                    Webcam or mobile camera over physical marker ink
                  </p>
                </div>
              </>
            )}
          </div>
        )}

        {/* SAM 3.1 Mask badge overlay */}
        {samMasks != null && (
          <div className="absolute top-3 right-3 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-accent/20 text-accent border border-accent/40 backdrop-blur-md shadow-card animate-fade-in flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
            SAM 3.1 MASKS GROUNDED
          </div>
        )}
      </div>

      {/* Action Controls */}
      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          <button
            onClick={cameraActive ? stopCamera : startCamera}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all duration-200 ${
              cameraActive
                ? "bg-bad/20 text-bad border border-bad/40 hover:bg-bad/30"
                : "bg-accent/15 text-accent border border-accent/40 hover:bg-accent/25"
            }`}
          >
            {cameraActive ? <VideoOff size={14} /> : <Video size={14} />}
            {cameraActive ? "Stop Camera" : "Enable Camera"}
          </button>

          {cameraActive && (
            <button
              onClick={captureFrame}
              className="flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg text-xs font-semibold bg-violet/20 text-violet border border-violet/40 hover:bg-violet/30 transition-all"
            >
              <Camera size={14} />
              Ground
            </button>
          )}
        </div>

        <div className="flex gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-[11px] text-ink bg-subtle hover:bg-line border border-line transition-colors"
          >
            <Upload size={12} />
            Upload Photo
          </button>
          {onSampleSelect && (
            <button
              onClick={onSampleSelect}
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-[11px] text-ink bg-subtle hover:bg-line border border-line transition-colors"
            >
              <FileImage size={12} />
              Sample Paper
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
