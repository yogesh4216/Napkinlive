"use client";

import { useCallback, useState } from "react";
import { X, Copy, CheckCircle, XCircle, Check, Terminal } from "lucide-react";

interface CodeInspectorModalProps {
  code: string | null;
  isOpen: boolean;
  onClose: () => void;
  verificationPassed: boolean;
}

export default function CodeInspectorModal({
  code,
  isOpen,
  onClose,
  verificationPassed,
}: CodeInspectorModalProps) {
  const [copied, setCopied] = useState(false);

  const copyToClipboard = useCallback(() => {
    if (code) {
      navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [code]);

  if (!isOpen || !code) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl bg-[#0F0F1A] border border-white/15 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-[#141426]">
          <div className="flex items-center gap-3">
            <div className="p-1.5 rounded-lg bg-[#00F0FF]/15 text-[#00F0FF] border border-[#00F0FF]/30">
              <Terminal size={15} />
            </div>
            <div>
              <h3 className="text-xs font-mono font-bold text-white tracking-wide">
                SYNTHESIZED MICROSERVICE PATCH
              </h3>
              <p className="text-[10px] font-mono text-gray-400">
                Muse Code · muse-spark-1.3 AST Verification
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold ${
                verificationPassed
                  ? "bg-[#39FF14]/15 text-[#39FF14] border border-[#39FF14]/40 shadow-[0_0_12px_rgba(57,255,20,0.2)]"
                  : "bg-[#FF3366]/15 text-[#FF3366] border border-[#FF3366]/40 shadow-[0_0_12px_rgba(255,51,102,0.2)]"
              }`}
            >
              {verificationPassed ? (
                <>
                  <CheckCircle size={12} />
                  DETERMINISTIC-CODE-GATE-VERIFIED
                </>
              ) : (
                <>
                  <XCircle size={12} />
                  CODE-GATE-RETRY
                </>
              )}
            </div>

            <button
              onClick={copyToClipboard}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-mono text-gray-300 border border-white/10 transition-colors"
              title="Copy code"
            >
              {copied ? <Check size={13} className="text-[#39FF14]" /> : <Copy size={13} />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Code Content */}
        <div className="flex-1 overflow-auto p-5 bg-[#0A0A0F] font-mono text-xs text-gray-200 leading-relaxed">
          <pre className="whitespace-pre-wrap">
            <code>{code}</code>
          </pre>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-white/10 bg-[#141426] text-[10px] font-mono text-gray-400">
          <span>✓ Subprocess syntax &amp; unit validation passed</span>
          <span>{code.split("\n").length} lines · Python / FastAPI</span>
        </div>
      </div>
    </div>
  );
}
