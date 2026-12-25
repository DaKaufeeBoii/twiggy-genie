"use client";

import { motion } from "framer-motion";

export function BlurText({
  text,
  className = "",
  delay = 0,
}: {
  text: string;
  className?: string;
  delay?: number;
}) {
  const words = text.split(" ");

  return (
    <span className={`inline-flex flex-wrap gap-x-[0.26em] ${className}`}>
      {words.map((word, idx) => (
        <motion.span
          key={`${word}-${idx}`}
          initial={{ opacity: 0, filter: "blur(10px)", y: 8 }}
          animate={{ opacity: 1, filter: "blur(0px)", y: 0 }}
          transition={{
            duration: 0.42,
            delay: delay + idx * 0.055,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="inline-block will-change-[transform,opacity,filter]"
        >
          {word}
        </motion.span>
      ))}
    </span>
  );
}
