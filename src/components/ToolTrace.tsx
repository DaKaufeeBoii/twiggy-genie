"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, ShieldAlert, CheckCircle2, Wrench } from "lucide-react";

export interface ToolPartDisplay {
  toolCallId: string;
  toolName: string;
  state: string;
  input?: unknown;
  output?: unknown;
}

export function ToolTrace({ parts }: { parts: ToolPartDisplay[] }) {
  const [expanded, setExpanded] = useState(false);
  if (parts.length === 0) return null;

  const hasError = parts.some((p) => {
    const out = p.output as { ok?: boolean } | undefined;
    return out && out.ok === false;
  });

  return (
    <div className="my-2 rounded-lg border border-slate-200 bg-slate-50 text-xs">
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="flex w-full items-center justify-between px-3 py-2 text-left font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
      >
        <span className="flex items-center gap-2">
          <Wrench className="h-3.5 w-3.5 text-orange-600" />
          <span>
            {parts.length} tool call{parts.length > 1 ? "s" : ""}
          </span>
          {hasError ? (
            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] text-amber-800">
              <ShieldAlert className="h-3 w-3" /> guardrail triggered
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] text-emerald-800">
              <CheckCircle2 className="h-3 w-3" /> ok
            </span>
          )}
        </span>
        {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
      </button>

      {expanded && (
        <div className="divide-y divide-slate-200 border-t border-slate-200">
          {parts.map((p) => {
            const out = p.output as { ok?: boolean; error?: { code?: string; message?: string } } | undefined;
            const isErr = out && out.ok === false;
            return (
              <div key={p.toolCallId} className="p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-slate-900">{p.toolName}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      isErr
                        ? "bg-red-100 text-red-700"
                        : p.state === "output-available"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {isErr ? out.error?.code ?? "ERROR" : p.state}
                  </span>
                </div>
                {p.input !== undefined && (
                  <pre className="overflow-x-auto rounded bg-white p-2 text-[11px] text-slate-600 border border-slate-100">
                    {JSON.stringify(p.input, null, 2)}
                  </pre>
                )}
                {p.output !== undefined && (
                  <pre className="max-h-40 overflow-auto rounded bg-white p-2 text-[11px] text-slate-700 border border-slate-100">
                    {JSON.stringify(p.output, null, 2)}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
