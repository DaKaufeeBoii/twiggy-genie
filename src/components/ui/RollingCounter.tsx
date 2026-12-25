"use client";

import { animate, useMotionValue } from "framer-motion";
import { useEffect, useState } from "react";

export function RollingCounter({
  value,
  prefix = "₹",
  className = "",
}: {
  value: number;
  prefix?: string;
  className?: string;
}) {
  const mv = useMotionValue(value);
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const controls = animate(mv, value, {
      duration: 0.42,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [value, mv]);

  return (
    <span className={`font-mono tabular-nums ${className}`}>
      {prefix}
      {display.toLocaleString("en-IN")}
    </span>
  );
}
