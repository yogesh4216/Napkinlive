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
      style: "bg-[#39FF14]/15 text-[#39FF14] border-[#39FF14]/40 shadow-[0_0_12px_rgba(57,255,20,0.2)]",
      icon: <CheckCircle2 size={11} className="text-[#39FF14]" />,
    };
  }
  if (upper.includes("RETRY") || upper.includes("FAIL")) {
    return {
      style: "bg-[#FF3366]/15 text-[#FF3366] border-[#FF3366]/40 shadow-[0_0_12px_rgba(255,51,102,0.2)]",
      icon: <AlertOctagon size={11} className="text-[#FF3366]" />,
    };
  }
  if (upper.includes("SPARK") || upper.includes("DIRECTOR")) {
    return {
      style: "bg-[#FF00E5]/15 text-[#FF00E5] border-[#FF00E5]/40 shadow-[0_0_12px_rgba(255,0,229,0.2)]",
      icon: <Cpu size={11} className="text-[#FF00E5]" />,
    };
  }
  if (upper.includes("SAM") || upper.includes("GROUND")) {
    return {
      style: "bg-[#00F0FF]/15 text-[#00F0FF] border-[#00F0FF]/40 shadow-[0_0_12px_rgba(0,240,255,0.2)]",
      icon: <Layers size={11} className="text-[#00F0FF]" />,
    };
  }
  return {
    style: "bg-white/5 text-gray-300 border-white/10",
    icon: <Sparkles size={11} className="text-gray-400" />,
  };
}

export default function ProvenanceFooter({ badges }: ProvenanceFooterProps) {
  if (badges.length === 0) return null;

  return (
    <div className="flex items-center gap-2 px-4 py-2 overflow-x-auto bg-[#07070B] border-t border-white/5">
      <div className="flex items-center gap-1.5 shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-[#00F0FF]" />
        <span className="text-[10px] font-mono font-bold text-gray-400 uppercase tracking-widest">
          Epistemic Provenance
        </span>
      </div>
      <div className="w-px h-3.5 bg-white/10 shrink-0" />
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
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-mono font-bold border whitespace-nowrap ${style}`}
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
