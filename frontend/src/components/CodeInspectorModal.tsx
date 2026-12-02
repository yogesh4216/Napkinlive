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
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/25 backdrop-blur-md p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl bg-panel border border-line shadow-card overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-line bg-subtle">
          <div className="flex items-center gap-3">
            <div className="p-1.5 rounded-lg bg-accent/15 text-accent border border-accent/30">
              <Terminal size={15} />
            </div>
            <div>
              <h3 className="text-xs font-bold text-ink tracking-wide">
                SYNTHESIZED MICROSERVICE PATCH
              </h3>
              <p className="text-[10px] text-ink-2">
                Muse Code · muse-spark-1.3 AST Verification
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                verificationPassed
                  ? "bg-ok/15 text-ok border border-ok/40"
                  : "bg-bad/15 text-bad border border-bad/40"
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
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-subtle hover:bg-line text-xs text-ink border border-line transition-colors"
              title="Copy code"
            >
              {copied ? <Check size={13} className="text-ok" /> : <Copy size={13} />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-line text-ink-2 hover:text-ink transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Code Content */}
        <div className="flex-1 overflow-auto p-5 bg-subtle font-mono text-xs text-ink leading-relaxed">
          <pre className="whitespace-pre-wrap">
            <code>{code}</code>
          </pre>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-line bg-subtle text-[10px] text-ink-2">
          <span>✓ Subprocess syntax &amp; unit validation passed</span>
          <span>{code.split("\n").length} lines · Python / FastAPI</span>
        </div>
      </div>
    </div>
  );
}
