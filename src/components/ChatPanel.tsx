"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import {
  Send,
  Sparkles,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Square,
  Copy,
  Check,
  ArrowDown,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  DishCardList,
  RestaurantCardList,
  type DishCardData,
  type RestaurantCardData,
} from "./DiscoveryCards";
import { OrderPreviewCard, type PreviewOrderData } from "./OrderPreviewCard";
import { ToolTrace, type ToolPartDisplay } from "./ToolTrace";
import { ShinyText } from "./ui/ShinyText";

const WELCOME_CARDS = [
  {
    title: "Spicy under ₹300",
    subtitle: "Fast delivery under 30 mins",
    prompt: "Order something spicy under ₹300 that arrives in 30 minutes",
  },
  {
    title: "Top rated nearby",
    subtitle: "Best restaurants in your city",
    prompt: "Show me top rated restaurants near me",
  },
  {
    title: "Light & healthy",
    subtitle: "Hinglish · budget friendly",
    prompt: "Kuch light aur healthy under ₹250 batao",
  },
  {
    title: "Chef's surprise",
    subtitle: "Pick a safe meal for me",
    prompt: "Surprise me with a safe, highly rated meal under ₹350",
  },
];

const QUICK_CHIPS = [
  { label: "Make it two", text: "Make it two" },
  { label: "/preview", text: "Preview my order" },
  { label: "/cart", text: "Show my cart" },
  { label: "/track", text: "Track my latest order" },
  { label: "Yes", text: "Yes" },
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
  onOpenCartTab,
  cartItemCount = 0,
  cartSingleItem = false,
  hasActiveConfirmation = false,
  requiresHighValueConfirmation = false,
  hasActiveOrder = false,
}: {
  onToolsComplete: () => void;
  externalMessage: string | null;
  onClearExternalMessage: () => void;
  statusUpdates?: OrderStatusBanner[];
  onOpenCartTab?: () => void;
  cartItemCount?: number;
  cartSingleItem?: boolean;
  hasActiveConfirmation?: boolean;
  requiresHighValueConfirmation?: boolean;
  hasActiveOrder?: boolean;
}) {
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceOut, setVoiceOut] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const voiceOutRef = useRef(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastSpokenIdRef = useRef<string | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const transcriptRef = useRef("");
  const holdingRef = useRef(false);
  const holdStartRef = useRef(0);

  const cleanTextForSpeech = (raw: string): string =>
    raw
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[`*_#>-]/g, " ")
      .replace(/₹\s*(\d+)/g, "rupees $1")
      .replace(/\s+/g, " ")
      .trim();

  const stopSpeaking = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  const speakText = (rawText: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const cleaned = cleanTextForSpeech(rawText);
    if (!cleaned) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = "en-IN";
    utterance.rate = 1.03;
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.toLowerCase() === "en-in" && /google|microsoft|natural/i.test(v.name)) ||
      voices.find((v) => v.lang.toLowerCase() === "en-in") ||
      voices.find((v) => v.lang.toLowerCase().startsWith("en-gb"));
    if (preferred) utterance.voice = preferred;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const { messages, sendMessage, status, error, stop } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
    onFinish: ({ message }) => {
      onToolsComplete();
      if (voiceOutRef.current) {
        const text = message.parts
          .filter((p): p is { type: "text"; text: string } => p.type === "text")
          .map((p) => p.text)
          .join(" ")
          .trim();
        if (text && lastSpokenIdRef.current !== message.id) {
          lastSpokenIdRef.current = message.id;
          speakText(text);
        }
      }
    },
  });

  const startHoldToSpeak = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (isBusy || holdingRef.current) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if pointer capture is unavailable
    }
    setVoiceError(null);
    stopSpeaking();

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
      setVoiceError(
        "Voice input is not supported in this browser. Please use Chrome or Edge over HTTPS/localhost.",
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      recognitionRef.current = rec;
      transcriptRef.current = "";
      holdingRef.current = true;
      holdStartRef.current = Date.now();
      rec.lang = "en-IN";
      rec.interimResults = true;
      rec.continuous = true;
      rec.maxAlternatives = 1;
      setListening(true);

      rec.onresult = (evt) => {
        let combined = "";
        for (let i = 0; i < evt.results.length; i++) {
          combined += evt.results[i][0].transcript + " ";
        }
        const transcript = combined.trim();
        if (transcript) {
          transcriptRef.current = transcript;
          setInput(transcript);
        }
      };

      rec.onerror = (evt) => {
        holdingRef.current = false;
        setListening(false);
        if (evt.error === "aborted") return;
        const msg =
          evt.error === "not-allowed"
            ? "Microphone permission denied. Allow mic access in browser settings."
            : evt.error === "no-speech"
              ? "No speech detected. Hold the mic button while speaking."
              : `Voice error: ${evt.error}`;
        setVoiceError(msg);
      };

      rec.onend = () => {
        setListening(false);
        recognitionRef.current = null;
        const finalText = transcriptRef.current.trim();
        transcriptRef.current = "";
        if (finalText) {
          setInput("");
          sendMessage({ text: finalText });
        } else if (Date.now() - holdStartRef.current < 350) {
          setVoiceError("Hold the mic button while speaking, then release to send.");
        }
      };

      rec.start();
    } catch {
      holdingRef.current = false;
      setListening(false);
      setVoiceError("Could not start microphone. Please try again.");
    }
  };

  const stopHoldToSpeak = () => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    try {
      recognitionRef.current?.stop();
    } catch {
      setListening(false);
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
    const el = scrollRef.current;
    if (!el || messages.length === 0) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 260) {
      requestAnimationFrame(() => {
        el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      });
    }
  }, [messages, status]);

  // Auto-grow textarea height
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(132, ta.scrollHeight)}px`;
  }, [input]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBtn(distanceFromBottom > 180);
  };

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    setShowScrollBtn(false);
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    });
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isBusy) return;
    setInput("");
    sendMessage({ text: trimmed });
  };

  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-[#E7E4DC] bg-white shadow-[0_1px_3px_rgba(20,20,19,0.04)]">
      {/* Panel Header */}
      <div className="flex items-center justify-between border-b border-[#E7E4DC] bg-white/90 px-4 py-3 backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#FFF1EB] text-[#FF5A1F]">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <span className="font-display text-sm font-bold text-[#141413]">Genie Assistant</span>
          {isBusy && (
            <span className="ml-1 hidden rounded-full bg-[#FFF1EB] px-2 py-0.5 text-[10px] font-semibold text-[#E54912] sm:inline">
              live
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {isSpeaking && (
            <button
              type="button"
              onClick={stopSpeaking}
              className="inline-flex items-center gap-1 rounded-full border border-[#FF5A1F]/40 bg-[#FFF1EB] px-2.5 py-1 text-[11px] font-medium text-[#E54912] hover:bg-[#FFE4D6]"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              <span>Stop</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const next = !voiceOut;
              voiceOutRef.current = next;
              setVoiceOut(next);
              if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
                window.speechSynthesis.cancel();
              } else if (next && typeof window !== "undefined" && "speechSynthesis" in window) {
                // Prime speechSynthesis on user gesture so browsers allow async playback
                window.speechSynthesis.cancel();
                const primer = new SpeechSynthesisUtterance("");
                window.speechSynthesis.speak(primer);
              }
            }}
            title={voiceOut ? "Mute voice replies" : "Read replies aloud"}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              voiceOut
                ? "border-[#FF5A1F]/40 bg-[#FFF1EB] text-[#E54912]"
                : "border-[#E7E4DC] bg-[#FAF8F4] text-[#5C5852] hover:bg-[#F4F1EA]"
            }`}
          >
            {voiceOut ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{voiceOut ? "Voice on" : "Voice"}</span>
          </button>
        </div>
      </div>

      {/* Message Stream */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 space-y-4 overflow-y-auto px-4 py-5"
      >
        {messages.length === 0 && (
          <div className="mx-auto flex h-full max-w-xl flex-col justify-center space-y-5 py-4 text-center">
            <div className="space-y-1.5">
              <div className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-[#FFF1EB] px-3 py-1 text-[11px] font-semibold text-[#E54912]">
                <Sparkles className="h-3 w-3" />
                <span>Personalized food assistant</span>
              </div>
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#141413] sm:text-3xl">
                What are you craving today?
              </h2>
              <p className="mx-auto max-w-md text-sm leading-relaxed text-[#5C5852]">
                Tell Genie your mood, budget, or time limit in English or Hinglish. Every pick matches your diet and allergens automatically.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
              {WELCOME_CARDS.map((card) => (
                <button
                  key={card.title}
                  type="button"
                  onClick={() => sendMessage({ text: card.prompt })}
                  className="group rounded-2xl border border-[#E7E4DC] bg-white p-3.5 shadow-[0_1px_2px_rgba(20,20,19,0.03)] transition-all hover:-translate-y-0.5 hover:border-[#FF5A1F]/40 hover:bg-[#FFF9F6] hover:shadow-sm"
                >
                  <div className="font-display text-sm font-bold text-[#141413] group-hover:text-[#E54912]">
                    {card.title}
                  </div>
                  <div className="mt-0.5 text-xs text-[#6B7280]">{card.subtitle}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.length === 0 && false && (
          <div className="hidden">
            <div>
              {([] as string[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage({ text: q })}
                  className="rounded-full border border-[#E7E4DC] bg-white px-3.5 py-2 text-xs font-medium text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.03)] transition-all hover:border-[#FF5A1F]/50 hover:bg-[#FFF1EB]"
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
          const combinedText = textParts.map((t) => t.text).join("\n").trim();

          const toolParts: ToolPartDisplay[] = [];
          let latestPreview: PreviewOrderData | null = null;
          let foundRestaurants: RestaurantCardData[] | null = null;
          let menuPayload: { restaurantName: string; dishes: DishCardData[] } | null = null;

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
              const toolName = tp.toolName ?? tp.type.replace(/^tool-/, "");
              toolParts.push({
                toolCallId: tp.toolCallId,
                toolName,
                state: tp.state,
                input: tp.input,
                output: tp.output,
              });

              if (toolName === "preview_order" && tp.output) {
                const res = tp.output as { ok?: boolean; data?: PreviewOrderData };
                if (res.ok && res.data?.confirmationId) {
                  latestPreview = res.data;
                }
              } else if (toolName === "search_restaurants" && tp.output) {
                const res = tp.output as { ok?: boolean; data?: RestaurantCardData[] };
                if (res.ok && Array.isArray(res.data) && res.data.length > 0) {
                  foundRestaurants = res.data;
                }
              } else if (toolName === "get_menu" && tp.output) {
                const res = tp.output as {
                  ok?: boolean;
                  data?: { restaurant?: { name?: string }; dishes?: DishCardData[] };
                };
                if (res.ok && Array.isArray(res.data?.dishes) && res.data.dishes.length > 0) {
                  menuPayload = {
                    restaurantName: res.data.restaurant?.name ?? "Restaurant",
                    dishes: res.data.dishes,
                  };
                }
              }
            }
          }

          return (
            <div
              key={m.id}
              className={`group flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm sm:max-w-[82%] ${
                  m.role === "user"
                    ? "bg-[#141413] text-white"
                    : "border border-[#E7E4DC] bg-[#FAF8F4]/70 text-[#141413]"
                }`}
              >
                {m.role === "assistant" && toolParts.length > 0 && (
                  <ToolTrace parts={toolParts} />
                )}

                {m.role === "assistant" && latestPreview && (
                  <OrderPreviewCard
                    preview={latestPreview}
                    onEdit={onOpenCartTab}
                    onQuickApprove={() => {
                      if (latestPreview?.requiresHighValueConfirmation && onOpenCartTab) {
                        onOpenCartTab();
                      } else {
                        sendMessage({ text: "Yes" });
                      }
                    }}
                  />
                )}

                {m.role === "assistant" && !latestPreview && menuPayload && (
                  <DishCardList
                    restaurantName={menuPayload.restaurantName}
                    dishes={menuPayload.dishes}
                    onAddedToCart={onToolsComplete}
                  />
                )}

                {m.role === "assistant" && !latestPreview && !menuPayload && foundRestaurants && (
                  <RestaurantCardList
                    restaurants={foundRestaurants}
                    onViewMenu={(rest) =>
                      sendMessage({ text: `Show me the menu for ${rest.name} (${rest.id})` })
                    }
                  />
                )}

                {m.role === "user" ? (
                  <div className="whitespace-pre-wrap leading-relaxed">{combinedText}</div>
                ) : (
                  combinedText && (
                    <div className="chat-markdown leading-relaxed">
                      <ReactMarkdown>{combinedText}</ReactMarkdown>
                    </div>
                  )
                )}

                {m.role === "assistant" && combinedText && (
                  <div className="mt-1.5 flex justify-end opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => handleCopy(m.id, combinedText)}
                      title="Copy reply"
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-[#8A847A] hover:bg-[#F4F1EA] hover:text-[#141413]"
                    >
                      {copiedId === m.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Copy
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => speakText(combinedText)}
                      title="Listen to reply"
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-[#8A847A] hover:bg-[#F4F1EA] hover:text-[#141413]"
                    >
                      <Volume2 className="h-3 w-3" /> Listen
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isBusy && (
          <div className="flex items-center gap-2 px-1 text-xs">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#FF5A1F]" />
            <ShinyText text="Checking menus & safety guardrails..." />
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {error.message || "Something went wrong. Check your GEMINI_API_KEY."}
          </div>
        )}
        {voiceError && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
            {voiceError}
          </div>
        )}
        {listening && (
          <div className="flex items-center gap-2 rounded-xl border border-[#FF5A1F]/30 bg-[#FFF1EB] p-2.5 text-xs font-medium text-[#E54912]">
            <span className="h-2 w-2 animate-ping rounded-full bg-[#FF5A1F]" />
            <span>Listening… release the mic button to send.</span>
          </div>
        )}
      </div>

      {/* Scroll to bottom FAB */}
      {showScrollBtn && messages.length > 0 && (
        <button
          type="button"
          onClick={scrollToBottom}
          aria-label="Scroll to latest message"
          className="absolute bottom-36 right-5 inline-flex items-center gap-1 rounded-full border border-[#E7E4DC] bg-white px-3 py-1.5 text-[11px] font-medium text-[#141413] shadow-md hover:bg-[#FAF8F4]"
        >
          <ArrowDown className="h-3.5 w-3.5" /> Latest
        </button>
      )}

      {/* Prompt Bar Composer */}
      <div className="border-t border-[#E7E4DC] bg-[#FAF8F4]/70 p-3">
        {(() => {
          const contextualChips: Array<{ label: string; text: string }> = [];
          if (messages.length > 0 && cartSingleItem) {
            contextualChips.push({ label: "Make it two", text: "Make it two" });
          }
          if (messages.length > 0 && cartItemCount > 0 && !hasActiveConfirmation) {
            contextualChips.push({ label: "/preview", text: "Preview my order" });
          }
          if (messages.length > 0 && hasActiveConfirmation && !requiresHighValueConfirmation) {
            contextualChips.push({ label: "Yes, confirm order", text: "Yes" });
          }
          if (cartItemCount > 0) contextualChips.push({ label: "/cart", text: "Show my cart" });
          if (hasActiveOrder) contextualChips.push({ label: "/track", text: "Track my latest order" });

          if (contextualChips.length === 0) return null;
          return (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {contextualChips.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={isBusy}
                  onClick={() => sendMessage({ text: chip.text })}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                    chip.label.startsWith("/")
                      ? "border-[#E8E1D8] bg-white font-mono text-[#4B5563] hover:border-[#FF5A1F]/50 hover:text-[#FF5A1F]"
                      : chip.label.startsWith("Yes")
                        ? "border-[#174C3A]/30 bg-[#174C3A]/10 text-[#174C3A] hover:bg-[#174C3A]/20"
                        : "border-[#E8E1D8] bg-white text-[#4B5563] hover:bg-[#F4F0E8]"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          );
        })()}
        <form
          onSubmit={handleSubmit}
          className="flex items-end gap-2 rounded-2xl border border-[#E7E4DC] bg-white p-1.5 shadow-[0_1px_2px_rgba(20,20,19,0.03)] focus-within:border-[#FF5A1F]"
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder="Order food or track..."
            className="min-h-[40px] max-h-32 flex-1 resize-none overflow-x-hidden bg-transparent px-2.5 py-2 text-sm leading-5 text-[#141413] placeholder:truncate placeholder:text-[#8A847A] focus:outline-none"
          />
          <button
            type="button"
            onPointerDown={startHoldToSpeak}
            onPointerUp={stopHoldToSpeak}
            onPointerCancel={stopHoldToSpeak}
            onContextMenu={(e) => e.preventDefault()}
            disabled={isBusy}
            title="Hold to speak (en-IN)"
            className={`inline-flex h-9 w-9 shrink-0 touch-none select-none items-center justify-center rounded-xl border transition-all ${
              listening
                ? "scale-110 border-[#FF5A1F] bg-[#FFF1EB] text-[#E54912] ring-2 ring-[#FF5A1F]/30"
                : "border-[#E7E4DC] bg-[#FAF8F4] text-[#5C5852] hover:bg-[#F4F1EA]"
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          {isBusy ? (
            <button
              type="button"
              onClick={() => stop()}
              title="Stop generating"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#141413] text-white transition-colors hover:bg-[#333]"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              title="Send message"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FF5A1F] text-white transition-colors hover:bg-[#E54912] disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
