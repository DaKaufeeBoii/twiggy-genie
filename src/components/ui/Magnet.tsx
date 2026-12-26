"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";

export function Magnet({
  children,
  maxOffset = 4,
  className = "",
}: {
  children: React.ReactNode;
  maxOffset?: number;
  className?: string;
}) {
  const shouldReduceMotion = useReducedMotion();
  const [pos, setPos] = useState({ x: 0, y: 0 });

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={`inline-block ${className}`}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const relX = (e.clientX - rect.left) / rect.width - 0.5;
        const relY = (e.clientY - rect.top) / rect.height - 0.5;
        setPos({
          x: Math.max(-maxOffset, Math.min(maxOffset, relX * maxOffset * 2)),
          y: Math.max(-maxOffset, Math.min(maxOffset, relY * maxOffset * 2)),
        });
      }}
      onMouseLeave={() => setPos({ x: 0, y: 0 })}
      animate={{ x: pos.x, y: pos.y }}
      transition={{ type: "spring", stiffness: 220, damping: 18 }}
    >
      {children}
    </motion.div>
  );
}
