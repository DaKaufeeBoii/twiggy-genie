"use client";

import { useEffect, useState } from "react";
import { X, Copy, Check, Terminal } from "lucide-react";

const TOOLS = [
  "search_restaurants",
  "get_menu",
  "add_to_cart",
  "view_cart",
  "preview_order",
  "place_order",
  "track_order",
  "cancel_order",
];

export function McpConnectModal({ onClose }: { onClose: () => void }) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const endpoint =
    typeof window !== "undefined"
      ? `${window.location.origin}/mcp`
      : "https://twiggy-genie-olive-nine.vercel.app/mcp";

  const cursorConfig = JSON.stringify(
    {
      mcpServers: {
        "twiggy-genie": {
          url: endpoint,
          headers: { Authorization: "Bearer <YOUR_TOKEN>" },
        },
      },
    },
    null,
    2,
  );

  const tokenCurl = `curl -X POST ${endpoint.replace("/mcp", "/api/eval/token")} \\
  -H "Content-Type: application/json" \\
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'`;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const copy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((p) => (p === key ? null : p)), 1500);
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/40 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Connect an AI Assistant (MCP)"
        className="w-full max-w-lg rounded-2xl border border-[#E8E1D8] bg-white p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-2 border-b border-[#E8E1D8] pb-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#174C3A]/10 text-[#174C3A]">
              <Terminal className="h-4 w-4" />
            </span>
            <div>
              <h3 className="font-display text-base font-bold text-[#1F2937]">
                Connect an AI Assistant (MCP)
              </h3>
              <p className="text-[11px] text-[#6B7280]">
                Remote Streamable HTTP • Bearer Auth • Per-user isolated
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close MCP dialog"
            className="rounded-lg p-1 text-[#6B7280] hover:bg-[#FAF7F2]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <div className="mb-1 flex items-center justify-between font-medium text-[#1F2937]">
              <span>1. Get a Bearer token</span>
              <button
                type="button"
                onClick={() => copy("curl", tokenCurl)}
                className="inline-flex items-center gap-1 text-[11px] text-[#FF5A1F] hover:underline"
              >
                {copiedKey === "curl" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedKey === "curl" ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl border border-[#E8E1D8] bg-[#FAF7F2] p-3 font-mono text-[10px] text-[#1F2937]">
              {tokenCurl}
            </pre>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between font-medium text-[#1F2937]">
              <span>2. Add to Cursor / MCP client</span>
              <button
                type="button"
                onClick={() => copy("cfg", cursorConfig)}
                className="inline-flex items-center gap-1 text-[11px] text-[#FF5A1F] hover:underline"
              >
                {copiedKey === "cfg" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedKey === "cfg" ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl border border-[#E8E1D8] bg-[#FAF7F2] p-3 font-mono text-[10px] text-[#1F2937]">
              {cursorConfig}
            </pre>
          </div>

          <div>
            <div className="mb-1.5 font-medium text-[#1F2937]">Exposed tools (8)</div>
            <div className="flex flex-wrap gap-1.5">
              {TOOLS.map((t) => (
                <span
                  key={t}
                  className="rounded-full border border-[#E8E1D8] bg-[#FAF7F2] px-2.5 py-0.5 font-mono text-[10px] text-[#174C3A]"
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
