"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronsRight, Check, Loader2 } from "lucide-react";

export function SlideCommit({
  label,
  onCommit,
  disabled = false,
}: {
  label: string;
  onCommit: () => Promise<void> | void;
  disabled?: boolean;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [maxTravel, setMaxTravel] = useState(200);
  const [dragging, setDragging] = useState(false);
  const [state, setState] = useState<"idle" | "working" | "done">("idle");

  useEffect(() => {
    const update = () => {
      if (trackRef.current) {
        setMaxTravel(Math.max(1, trackRef.current.clientWidth - 44));
      }
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const updateProgressFromClientX = (clientX: number) => {
    const track = trackRef.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    const travel = Math.max(1, rect.width - 44);
    setMaxTravel(travel);
    const p = Math.min(1, Math.max(0, (clientX - rect.left - 22) / travel));
    setProgress(p);
    return p;
  };

  const triggerCommit = async () => {
    if (disabled || state !== "idle") return;
    setProgress(1);
    setState("working");
    try {
      await onCommit();
      setState("done");
    } catch {
      setState("idle");
      setProgress(0);
    }
  };

  return (
    <div
      ref={trackRef}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          void triggerCommit();
        }
      }}
      onPointerDown={(e) => {
        if (disabled || state !== "idle") return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
        updateProgressFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (!dragging) return;
        updateProgressFromClientX(e.clientX);
      }}
      onPointerUp={(e) => {
        if (!dragging) return;
        setDragging(false);
        const p = updateProgressFromClientX(e.clientX);
        if (p >= 0.8) {
          void triggerCommit();
        } else {
          setProgress(0);
        }
      }}
      className={`relative flex h-11 w-full select-none items-center overflow-hidden rounded-full border p-1 transition-colors ${
        state === "done"
          ? "border-emerald-600 bg-emerald-600 text-white"
          : "border-amber-300 bg-amber-50 text-amber-950"
      } ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-grab active:cursor-grabbing"}`}
    >
      <div
        className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-amber-400/25"
        style={{ width: `${Math.round(progress * 100)}%` }}
      />
      <div
        className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full shadow-sm ${
          state === "done" ? "bg-white text-emerald-700" : "bg-[#FF5A1F] text-white"
        }`}
        style={{
          transform: `translateX(${Math.round(progress * maxTravel)}px)`,
          transition: dragging ? "none" : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        {state === "working" ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : state === "done" ? (
          <Check className="h-4 w-4" />
        ) : (
          <ChevronsRight className="h-4 w-4" />
        )}
      </div>
      <span className="pointer-events-none absolute inset-0 flex items-center justify-center pl-8 text-xs font-semibold tracking-tight">
        {state === "working" ? "Approving..." : state === "done" ? "Approved — Placing" : label}
      </span>
    </div>
  );
}
