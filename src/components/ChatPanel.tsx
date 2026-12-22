"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { Send, Sparkles, Loader2, Mic, MicOff, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ToolTrace, type ToolPartDisplay } from "./ToolTrace";

const QUICK_PROMPTS = [
  "Order something spicy under ₹300 that arrives in 30 minutes",
  "Show me top rated restaurants near me",
  "Kuch light aur healthy under ₹250 batao",
  "Make it two",
  "Yes",
];

export interface OrderStatusBanner {
  key: string;
  orderId: string;
  status: string;
  restaurantName: string;
  etaMin: number;
}

export function ChatPanel({
  onToolsComplete,
  externalMessage,
  onClearExternalMessage,
  statusUpdates = [],
}: {
  onToolsComplete: () => void;
  externalMessage: string | null;
  onClearExternalMessage: () => void;
  statusUpdates?: OrderStatusBanner[];
}) {
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceOut, setVoiceOut] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastSpokenIdRef = useRef<string | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const { messages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
    onFinish: ({ message }) => {
      onToolsComplete();
      if (voiceOut && typeof window !== "undefined" && "speechSynthesis" in window) {
        const text = message.parts
          .filter((p): p is { type: "text"; text: string } => p.type === "text")
          .map((p) => p.text)
          .join(" ")
          .trim();
        if (text && lastSpokenIdRef.current !== message.id) {
          lastSpokenIdRef.current = message.id;
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
        }
      }
    },
  });

  const handleToggleMic = () => {
    setVoiceError(null);
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    type SpeechRecInstance = {
      lang: string;
      interimResults: boolean;
      continuous: boolean;
      maxAlternatives: number;
      onresult: (e: {
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
      }) => void;
      onerror: (e: { error: string }) => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError("Voice input is not supported in this browser. Please use Chrome or Edge over HTTPS/localhost.");
      return;
    }

    try {
      const rec = new SpeechRec();
      recognitionRef.current = rec;
      rec.lang = "en-IN";
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      setListening(true);
      rec.onresult = (evt) => {
        let combined = "";
        let isFinal = false;
        for (let i = 0; i < evt.results.length; i++) {
          combined += evt.results[i][0].transcript;
          if (evt.results[i].isFinal) isFinal = true;
        }
        const transcript = combined.trim();
        if (transcript) {
          setInput(transcript);
          if (isFinal) {
            setInput("");
            sendMessage({ text: transcript });
          }
        }
      };
      rec.onerror = (evt) => {
        setListening(false);
        const msg =
          evt.error === "not-allowed"
            ? "Microphone permission denied. Allow mic access in browser settings."
            : evt.error === "no-speech"
              ? "No speech detected. Please try speaking again."
              : `Voice error: ${evt.error}`;
        setVoiceError(msg);
      };
      rec.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };
      rec.start();
    } catch {
      setListening(false);
      setVoiceError("Could not start microphone.");
    }
  };

  const isBusy = status === "submitted" || status === "streaming";

  useEffect(() => {
    if (externalMessage && !isBusy) {
      sendMessage({ text: externalMessage });
      onClearExternalMessage();
    }
  }, [externalMessage, isBusy, sendMessage, onClearExternalMessage]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, status]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isBusy) return;
    setInput("");
    sendMessage({ text: trimmed });
  };

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-orange-600" />
          <span className="font-semibold text-slate-900">Genie Assistant</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setVoiceOut((v) => !v)}
            title={voiceOut ? "Mute voice replies" : "Read replies aloud"}
            className={`rounded-lg p-1.5 text-xs ${
              voiceOut ? "bg-orange-100 text-orange-700" : "text-slate-400 hover:bg-slate-100"
            }`}
          >
            {voiceOut ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <span className="text-[11px] text-slate-400">Powered by Twiggy MCP tools</span>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="mx-auto max-w-lg py-6 text-center space-y-4">
            <h3 className="text-base font-semibold text-slate-900">What are you craving today?</h3>
            <p className="text-xs text-slate-500">
              Genie respects your diet, allergens, and budget in code—and always previews before placing an order.
            </p>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-left text-xs text-slate-700 space-y-1.5">
              <div className="font-semibold text-slate-900">How to order in 4 steps:</div>
              <ol className="list-decimal list-inside space-y-1">
                <li>Check your <strong>City, Diet &amp; Allergens</strong> in <strong>Profile</strong> (top right).</li>
                <li>Ask Genie what you want (text, Hinglish, or tap the mic in Chrome/Edge).</li>
                <li>Review the <strong>itemized preview</strong> and ETA in chat or the right panel.</li>
                <li>Reply <strong>&ldquo;yes&rdquo;</strong> (or click <strong>Confirm Order</strong>) to place &amp; track live.</li>
              </ol>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {QUICK_PROMPTS.slice(0, 3).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage({ text: q })}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 hover:border-orange-300 hover:bg-orange-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => {
          const textParts = m.parts.filter(
            (p): p is { type: "text"; text: string } => p.type === "text",
          );
          const toolParts: ToolPartDisplay[] = [];
          for (const p of m.parts) {
            if (p.type.startsWith("tool-") || p.type === "dynamic-tool") {
              const tp = p as unknown as {
                toolCallId: string;
                toolName?: string;
                type: string;
                state: string;
                input?: unknown;
                output?: unknown;
              };
              toolParts.push({
                toolCallId: tp.toolCallId,
                toolName: tp.toolName ?? tp.type.replace(/^tool-/, ""),
                state: tp.state,
                input: tp.input,
                output: tp.output,
              });
            }
          }

          return (
            <div
              key={m.id}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                  m.role === "user"
                    ? "bg-orange-600 text-white"
                    : "bg-slate-100 text-slate-900"
                }`}
              >
                {m.role === "assistant" && toolParts.length > 0 && (
                  <ToolTrace parts={toolParts} />
                )}
                {textParts.map((tp, idx) => (
                  <div key={idx} className="whitespace-pre-wrap leading-relaxed">
                    {tp.text}
                  </div>
                ))}
              </div>
            </div>
          );
        })}

        {statusUpdates.map((u) => (
          <div
            key={u.key}
            className="mx-auto flex max-w-md items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900"
          >
            <span>
              <strong>{u.restaurantName}</strong>: Order status updated to{" "}
              <span className="font-semibold">{u.status.replace(/_/g, " ")}</span>
            </span>
            <span className="text-[11px] text-emerald-700">~{u.etaMin} min</span>
          </div>
        ))}

        {isBusy && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-orange-600" />
            <span>Genie is thinking...</span>
          </div>
        )}

        {error && (
          <div className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
            {error.message || "Something went wrong. Check your GEMINI_API_KEY."}
          </div>
        )}
        {voiceError && (
          <div className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">
            {voiceError}
          </div>
        )}
        {listening && (
          <div className="rounded-lg bg-orange-50 p-2 text-xs font-medium text-orange-700">
            Listening... speak your order now (tap mic again to stop).
          </div>
        )}
      </div>

      <div className="border-t border-slate-100 p-3">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.slice(3).map((q) => (
            <button
              key={q}
              type="button"
              disabled={isBusy}
              onClick={() => sendMessage({ text: q })}
              className="rounded-full border border-slate-200 px-2.5 py-1 text-[11px] text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Genie to find food, edit your cart, or track an order..."
            className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleToggleMic}
            disabled={isBusy}
            title="Voice order (en-IN)"
            className={`inline-flex items-center justify-center rounded-xl border px-3 py-2.5 text-sm ${
              listening
                ? "border-red-400 bg-red-50 text-red-600"
                : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="submit"
            disabled={isBusy || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
