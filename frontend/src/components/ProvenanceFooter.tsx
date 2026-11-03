"use client";

import { motion, AnimatePresence } from "framer-motion";

interface ProvenanceFooterProps {
  badges: string[];
}

function badgeStyle(badge: string): string {
  const upper = badge.toUpperCase();
  if (upper.includes("VERIFIED") || upper.includes("PASSED"))
    return "bg-cyber-green/15 text-cyber-green border-cyber-green/30";
  if (upper.includes("RETRY") || upper.includes("FAIL"))
    return "bg-node-down/15 text-node-down border-node-down/30";
  if (upper.includes("SAM") || upper.includes("MUSE") || upper.includes("SPARK"))
    return "bg-cyber-cyan/15 text-cyber-cyan border-cyber-cyan/30";
  return "bg-white/5 text-gray-400 border-white/10";
}

export default function ProvenanceFooter({ badges }: ProvenanceFooterProps) {
  if (badges.length === 0) return null;

  return (
    <div className="flex items-center gap-2 px-4 py-2 overflow-x-auto">
      <span className="text-[10px] text-gray-500 uppercase tracking-wider whitespace-nowrap flex-shrink-0">
        Provenance
      </span>
      <div className="w-px h-4 bg-white/10 flex-shrink-0" />
      <AnimatePresence mode="popLayout">
        {badges.map((badge, i) => (
          <motion.span
            key={`${badge}-${i}`}
            initial={{ opacity: 0, scale: 0.8, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ delay: i * 0.05 }}
            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-medium border whitespace-nowrap ${badgeStyle(badge)}`}
          >
            {badge}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}

