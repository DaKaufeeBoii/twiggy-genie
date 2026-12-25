"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ShieldAlert,
  CheckCircle2,
  Loader2,
  Code2,
} from "lucide-react";

export interface ToolPartDisplay {
  toolCallId: string;
  toolName: string;
  state: string;
  input?: unknown;
  output?: unknown;
}

function redactSensitive(value: unknown): unknown {
  if (typeof value === "string") {
    return value.replace(/<\/?untrusted_restaurant_data>/gi, "").trim();
  }
  if (Array.isArray(value)) return value.map(redactSensitive);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (/token|authorization|password|secret|apikey/i.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactSensitive(v);
      }
    }
    return out;
  }
  return value;
}

function summarizeToolCall(p: ToolPartDisplay): string {
  const out = p.output as { ok?: boolean; data?: unknown; error?: { code?: string; message?: string } } | undefined;
  const inp = (p.input ?? {}) as Record<string, unknown>;

  if (out && out.ok === false) {
    return out.error?.message ?? `Blocked (${out.error?.code ?? "ERROR"})`;
  }
  if (!out || out.ok !== true) {
    return `Running ${p.toolName.replace(/_/g, " ")}...`;
  }

  switch (p.toolName) {
    case "search_restaurants": {
      const list = Array.isArray(out.data) ? out.data : [];
      return `Found ${list.length} matching restaurant${list.length === 1 ? "" : "s"}`;
    }
    case "get_menu": {
      const d = out.data as { restaurant?: { name?: string }; dishes?: unknown[] };
      const count = d?.dishes?.length ?? 0;
      return `Loaded ${count} dish${count === 1 ? "" : "es"} from ${d?.restaurant?.name ?? "restaurant"}`;
    }
    case "add_to_cart": {
      const d = out.data as { items?: Array<{ name: string; quantity: number }>; totalAmount?: number };
      const qty = typeof inp.quantity === "number" ? inp.quantity : 1;
      if (qty === 0) return "Removed item from cart";
      return `Dietary check passed • cart updated (${d?.items?.length ?? 0} item${d?.items?.length === 1 ? "" : "s"}, ₹${d?.totalAmount ?? 0})`;
    }
    case "view_cart": {
      const d = out.data as { items?: unknown[]; totalAmount?: number };
      return `Viewed cart (${d?.items?.length ?? 0} items, ₹${d?.totalAmount ?? 0})`;
    }
    case "preview_order": {
      const d = out.data as { totalAmount?: number; etaMin?: number; requiresHighValueConfirmation?: boolean };
      return `Preview ready (not placed): ₹${d?.totalAmount ?? 0} • ETA ~${d?.etaMin ?? 0} min${d?.requiresHighValueConfirmation ? " (>₹2,000 gate)" : ""}`;
    }
    case "place_order": {
      const d = out.data as { orderId?: string; status?: string };
      return d?.orderId
        ? `Order placed (${d.status ?? "PLACED"}, ${d.orderId.slice(0, 8)})`
        : "Order submission pending";
    }
    case "track_order": {
      const d = out.data as { status?: string; etaMin?: number };
      return `Status: ${d?.status ?? "UNKNOWN"} (~${d?.etaMin ?? 0} min)`;
    }
    case "cancel_order": {
      return "Order cancelled";
    }
    default:
      return p.toolName.replace(/_/g, " ");
  }
}

export function ToolTrace({ parts }: { parts: ToolPartDisplay[] }) {
  const [expanded, setExpanded] = useState(false);
  const [showRaw, setShowRaw] = useState(false);
  if (parts.length === 0) return null;

  const hasError = parts.some((p) => {
    const out = p.output as { ok?: boolean } | undefined;
    return out && out.ok === false;
  });
  const isRunning = parts.some((p) => p.state !== "output-available" && p.output === undefined);

  return (
    <div className="mb-2.5 overflow-hidden rounded-xl border border-[#E7E4DC] bg-[#FAF8F4] text-xs">
      {/* Thought Line header */}
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[#5C5852] transition-colors hover:bg-[#F4F1EA]"
      >
        <span className="flex min-w-0 items-center gap-2">
          {isRunning ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#FF5A1F]" />
          ) : hasError ? (
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          )}
          <span className="truncate font-mono text-[11px] font-medium text-[#141413]">
            {parts.length} step{parts.length > 1 ? "s" : ""}
          </span>
          {hasError ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
              blocked
            </span>
          ) : isRunning ? (
            <span className="rounded-full bg-[#FFF1EB] px-2 py-0.5 text-[10px] font-semibold text-[#E54912]">
              running
            </span>
          ) : (
            <span className="rounded-full bg-[#174C3A]/10 px-2 py-0.5 text-[10px] font-semibold text-[#174C3A]">
              complete
            </span>
          )}
        </span>
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#8A847A]" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#8A847A]" />
        )}
      </button>

      {/* Call Chips */}
      {expanded && (
        <div className="space-y-1.5 border-t border-[#E7E4DC] bg-white p-2.5">
          {parts.map((p) => {
            const out = p.output as { ok?: boolean; error?: { code?: string } } | undefined;
            const isErr = out && out.ok === false;
            return (
              <div
                key={p.toolCallId}
                className={`rounded-lg border px-2.5 py-2 ${
                  isErr
                    ? "border-red-200 bg-red-50/70"
                    : "border-[#E7E4DC] bg-[#FAF8F4]/70"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-wide text-[#8A847A]">
                      {p.toolName}
                    </div>
                    <div className={`mt-0.5 text-[11px] leading-snug ${isErr ? "text-red-800" : "text-[#141413]"}`}>
                      {summarizeToolCall(p)}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                      isErr
                        ? "bg-red-100 text-red-700"
                        : p.output !== undefined
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-[#F4F1EA] text-[#5C5852]"
                    }`}
                  >
                    {isErr ? out.error?.code ?? "BLOCKED" : p.output !== undefined ? "OK" : "..."}
                  </span>
                </div>

                {showRaw && (
                  <div className="mt-2 space-y-1.5 border-t border-[#E7E4DC]/80 pt-2">
                    {p.input !== undefined && (
                      <pre className="overflow-x-auto rounded bg-white p-2 font-mono text-[10px] text-[#5C5852] border border-[#E7E4DC]">
                        {JSON.stringify(redactSensitive(p.input), null, 2)}
                      </pre>
                    )}
                    {p.output !== undefined && (
                      <pre className="max-h-40 overflow-auto rounded bg-white p-2 font-mono text-[10px] text-[#141413] border border-[#E7E4DC]">
                        {JSON.stringify(redactSensitive(p.output), null, 2)}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex justify-end pt-0.5">
            <button
              type="button"
              onClick={() => setShowRaw((r) => !r)}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-[#8A847A] hover:bg-[#F4F1EA] hover:text-[#141413]"
            >
              <Code2 className="h-3 w-3" />
              {showRaw ? "Hide raw JSON" : "View raw JSON"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
