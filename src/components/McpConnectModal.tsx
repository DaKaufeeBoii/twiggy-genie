"use client";

import { useEffect, useState } from "react";
import { X, Copy, Check, Terminal, KeyRound, Loader2 } from "lucide-react";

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
  const [personalToken, setPersonalToken] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);

  const endpoint =
    typeof window !== "undefined"
      ? `${window.location.origin}/mcp`
      : "https://twiggy-genie-olive-nine.vercel.app/mcp";

  const cursorConfig = JSON.stringify(
    {
      mcpServers: {
        "twiggy-genie": {
          url: endpoint,
          headers: { Authorization: `Bearer ${personalToken ?? "<YOUR_MCP_TOKEN>"}` },
        },
      },
    },
    null,
    2,
  );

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

  const generateToken = async () => {
    setGenerating(true);
    setTokenError(null);
    try {
      const res = await fetch("/api/auth/mcp-token", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setTokenError(data.error || "Could not generate MCP token.");
        return;
      }
      setPersonalToken(data.token);
    } catch {
      setTokenError("Network error while generating MCP token.");
    } finally {
      setGenerating(false);
    }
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
        aria-label="Connect via MCP"
        className="w-full max-w-lg rounded-2xl border border-[#E8E1D8] bg-white p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between border-b border-[#E8E1D8] pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#174C3A]/10 text-[#174C3A]">
              <Terminal className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-[#1F2937]">
                Connect Any AI via Remote MCP
              </h2>
              <p className="text-xs text-[#6B7280]">
                Use Claude Desktop, Cursor, or any MCP client with your personal Bearer token.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close MCP modal"
            className="rounded-lg p-1 text-[#6B7280] hover:bg-[#F4F0E8] hover:text-[#1F2937]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <div className="mb-1 flex items-center justify-between font-medium text-[#4B5563]">
              <span>1. Personal 7-day MCP Bearer Token</span>
              <button
                type="button"
                onClick={generateToken}
                disabled={generating}
                className="inline-flex items-center gap-1 rounded-full bg-[#174C3A] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#123D2E] disabled:opacity-50"
              >
                {generating ? <Loader2 className="h-3 w-3 animate-spin" /> : <KeyRound className="h-3 w-3" />}
                {personalToken ? "Regenerate" : "Generate token"}
              </button>
            </div>
            {tokenError && <p className="text-red-600">{tokenError}</p>}
            {personalToken && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#174C3A]/20 bg-[#EBF5EE] px-3 py-2 font-mono text-[11px] text-[#174C3A]">
                <span className="truncate">{personalToken}</span>
                <button
                  type="button"
                  onClick={() => copy("token", personalToken)}
                  className="shrink-0 inline-flex items-center gap-1 font-sans text-[11px] font-semibold"
                >
                  {copiedKey === "token" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedKey === "token" ? "Copied" : "Copy"}
                </button>
              </div>
            )}
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between font-medium text-[#4B5563]">
              <span>2. Paste into your MCP client config</span>
              <button
                type="button"
                onClick={() => copy("cfg", cursorConfig)}
                className="inline-flex items-center gap-1 text-[11px] text-[#FF5A1F] hover:underline"
              >
                {copiedKey === "cfg" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedKey === "cfg" ? "Copied" : "Copy JSON"}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl border border-[#E8E1D8] bg-[#FAF7F2] p-3 font-mono text-[11px] leading-relaxed text-[#1F2937]">
              {cursorConfig}
            </pre>
          </div>

          <div>
            <div className="mb-1.5 font-medium text-[#4B5563]">
              Exposed MCP Tools ({TOOLS.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TOOLS.map((t) => (
                <span
                  key={t}
                  className="rounded-md border border-[#E8E1D8] bg-[#FAF7F2] px-2 py-0.5 font-mono text-[10px] text-[#174C3A]"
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
