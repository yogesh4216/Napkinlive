"use client";

import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, AlertOctagon, Sparkles, Cpu, Layers } from "lucide-react";

interface ProvenanceFooterProps {
  badges: string[];
}

function getBadgeDetails(badge: string) {
  const upper = badge.toUpperCase();
  if (upper.includes("VERIFIED") || upper.includes("PASSED")) {
    return {
      style: "bg-ok/15 text-ok border-ok/40",
      icon: <CheckCircle2 size={11} className="text-ok" />,
    };
  }
  if (upper.includes("RETRY") || upper.includes("FAIL")) {
    return {
      style: "bg-bad/15 text-bad border-bad/40",
      icon: <AlertOctagon size={11} className="text-bad" />,
    };
  }
  if (upper.includes("SPARK") || upper.includes("DIRECTOR")) {
    return {
      style: "bg-violet/15 text-violet border-violet/40",
      icon: <Cpu size={11} className="text-violet" />,
    };
  }
  if (upper.includes("SAM") || upper.includes("GROUND")) {
    return {
      style: "bg-accent/15 text-accent border-accent/40",
      icon: <Layers size={11} className="text-accent" />,
    };
  }
  return {
    style: "bg-subtle text-ink border-line",
    icon: <Sparkles size={11} className="text-ink-2" />,
  };
}

export default function ProvenanceFooter({ badges }: ProvenanceFooterProps) {
  if (badges.length === 0) return null;

  return (
    <div className="flex items-center gap-2 px-4 py-2 overflow-x-auto bg-app border-t border-line">
      <div className="flex items-center gap-1.5 shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-accent" />
        <span className="text-[11px] font-semibold text-ink-3">
          Provenance
        </span>
      </div>
      <div className="w-px h-3.5 bg-subtle shrink-0" />
      <AnimatePresence mode="popLayout">
        {badges.map((badge, i) => {
          const { style, icon } = getBadgeDetails(badge);
          return (
            <motion.span
              key={`${badge}-${i}`}
              initial={{ opacity: 0, scale: 0.85, y: 3 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.85 }}
              transition={{ delay: i * 0.04 }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-bold border whitespace-nowrap ${style}`}
            >
              {icon}
              {badge}
            </motion.span>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
