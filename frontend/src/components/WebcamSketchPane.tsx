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
    <div className="glass-card flex flex-col h-full p-3.5 gap-3 bg-[#0F0F1A]/90 border border-white/10 shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between pb-2 border-b border-white/10">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-[#00F0FF]/10 text-[#00F0FF] border border-[#00F0FF]/20">
            <Camera size={14} />
          </div>
          <div>
            <h2 className="text-xs font-semibold text-white tracking-wide uppercase">
              Paper Sketch Feed
            </h2>
            <span className="text-[10px] text-gray-400 font-mono">
              SAM 3.1 Spatial Grounding
            </span>
          </div>
        </div>

        {cameraActive && (
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#FF3366]/20 border border-[#FF3366]/40">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF3366] animate-ping" />
            <span className="text-[10px] text-[#FF3366] font-mono font-bold uppercase tracking-wider">
              Live
            </span>
          </div>
        )}
      </div>

      {/* Video Viewport / Sketch Target */}
      <div className="relative flex-1 min-h-[220px] rounded-xl overflow-hidden bg-[#0A0A0F] border border-white/10 flex flex-col items-center justify-center group">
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
          <div className="w-full h-full bg-[radial-gradient(#00F0FF_1px,transparent_1px)] [background-size:16px_16px]" />
          <div className="absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 border-[#00F0FF]" />
          <div className="absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 border-[#00F0FF]" />
          <div className="absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 border-[#00F0FF]" />
          <div className="absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 border-[#00F0FF]" />
        </div>

        {!cameraActive && (
          <div className="relative z-10 flex flex-col items-center text-center p-4 gap-3">
            {lastCapture ? (
              <img
                src={lastCapture}
                alt="Captured Sketch"
                className="w-full h-36 object-contain rounded-lg border border-white/10"
              />
            ) : (
              <>
                <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-gray-400 group-hover:text-[#00F0FF] group-hover:border-[#00F0FF]/30 transition-all">
                  <Scan size={24} />
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-200">
                    Place paper sketch in frame
                  </p>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Webcam or mobile camera over physical marker ink
                  </p>
                </div>
              </>
            )}
          </div>
        )}

        {/* SAM 3.1 Mask badge overlay */}
        {samMasks != null && (
          <div className="absolute top-3 right-3 px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-[#00F0FF]/20 text-[#00F0FF] border border-[#00F0FF]/40 backdrop-blur-md shadow-md animate-fade-in flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00F0FF] animate-pulse" />
            SAM 3.1 MASKS GROUNDED
          </div>
        )}
      </div>

      {/* Action Controls */}
      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          <button
            onClick={cameraActive ? stopCamera : startCamera}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold font-mono transition-all duration-200 ${
              cameraActive
                ? "bg-[#FF3366]/20 text-[#FF3366] border border-[#FF3366]/40 hover:bg-[#FF3366]/30"
                : "bg-[#00F0FF]/15 text-[#00F0FF] border border-[#00F0FF]/40 hover:bg-[#00F0FF]/25 shadow-[0_0_15px_rgba(0,240,255,0.15)]"
            }`}
          >
            {cameraActive ? <VideoOff size={14} /> : <Video size={14} />}
            {cameraActive ? "Stop Camera" : "Enable Camera"}
          </button>

          {cameraActive && (
            <button
              onClick={captureFrame}
              className="flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg text-xs font-semibold font-mono bg-[#FF00E5]/20 text-[#FF00E5] border border-[#FF00E5]/40 hover:bg-[#FF00E5]/30 shadow-[0_0_15px_rgba(255,0,229,0.2)] transition-all"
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
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-[11px] font-mono text-gray-300 bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
          >
            <Upload size={12} />
            Upload Photo
          </button>
          {onSampleSelect && (
            <button
              onClick={onSampleSelect}
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-[11px] font-mono text-gray-300 bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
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
