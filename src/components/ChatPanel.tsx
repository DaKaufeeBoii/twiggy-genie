"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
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
  History,
  Trash2,
  MessageSquarePlus,
  X,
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
  voiceSummaryMode = true,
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
  voiceSummaryMode?: boolean;
}) {
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceOut, setVoiceOut] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const voiceOutRef = useRef(false);
  const voiceSummaryRef = useRef(voiceSummaryMode);
  voiceSummaryRef.current = voiceSummaryMode;
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [chatHistory, setChatHistory] = useState<
    Array<{ id: string; title: string; messageCount: number; updatedAt: string }>
  >([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const chatIdRef = useRef<string | null>(null);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastSpokenIdRef = useRef<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const holdingRef = useRef(false);
  const holdStartRef = useRef(0);
  const speakingTimerRef = useRef<number | null>(null);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
    const loadVoices = () => {
      if (synth) voicesRef.current = synth.getVoices();
    };
    loadVoices();
    if (synth) {
      synth.addEventListener?.("voiceschanged", loadVoices);
    }
    return () => {
      holdingRef.current = false;
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      if (speakingTimerRef.current) window.clearTimeout(speakingTimerRef.current);
      if (synth) {
        synth.removeEventListener?.("voiceschanged", loadVoices);
        synth.cancel();
      }
    };
  }, []);

  const cleanTextForSpeech = (raw: string): string =>
    raw
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[`*_#>-]/g, " ")
      .replace(/₹\s*(\d+)/g, "rupees $1")
      .replace(/\s+/g, " ")
      .trim();

  const summarizeForSpeech = (cleaned: string): string => {
    if (!voiceSummaryRef.current || cleaned.length <= 140) return cleaned;
    const sentences = cleaned.split(/(?<=[.!?])\s+/).filter(Boolean);
    if (sentences.length === 0) return cleaned.slice(0, 170);
    let summary = sentences[0];
    if (summary.length < 90 && sentences[1]) {
      summary = `${summary} ${sentences[1]}`;
    }
    if (summary.length > 190) {
      summary = `${summary.slice(0, 185).trimEnd()}...`;
    }
    return summary;
  };

  const stopSpeaking = () => {
    if (speakingTimerRef.current) {
      window.clearTimeout(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  const speakText = (rawText: string, forceFull = false) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const cleaned = cleanTextForSpeech(rawText);
    const spoken = forceFull ? cleaned : summarizeForSpeech(cleaned);
    if (!spoken) return;
    stopSpeaking();
    const utterance = new SpeechSynthesisUtterance(spoken);
    utterance.lang = "en-IN";
    utterance.rate = 1.03;
    const voices = voicesRef.current.length > 0 ? voicesRef.current : window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.toLowerCase() === "en-in" && /google|microsoft|natural/i.test(v.name)) ||
      voices.find((v) => v.lang.toLowerCase() === "en-in") ||
      voices.find((v) => v.lang.toLowerCase().startsWith("en-gb"));
    if (preferred) utterance.voice = preferred;
    const clearSpeak = () => {
      if (speakingTimerRef.current) {
        window.clearTimeout(speakingTimerRef.current);
        speakingTimerRef.current = null;
      }
      setIsSpeaking(false);
    };
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = clearSpeak;
    utterance.onerror = clearSpeak;
    // Safety fallback in case Chromium drops onend on long utterances
    speakingTimerRef.current = window.setTimeout(clearSpeak, Math.min(45_000, Math.max(8_000, spoken.length * 90)));
    window.speechSynthesis.speak(utterance);
  };

  const fetchChatHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await fetch("/api/chats");
      if (res.ok) {
        const data = (await res.json()) as {
          chats?: Array<{ id: string; title: string; messageCount: number; updatedAt: string }>;
        };
        setChatHistory(data.chats ?? []);
      }
    } catch {
      // ignore network error
    } finally {
      setLoadingHistory(false);
    }
  };

  const ensureChatSession = async (firstText: string): Promise<string | null> => {
    if (chatIdRef.current) return chatIdRef.current;
    try {
      const res = await fetch("/api/chats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: firstText.slice(0, 60) || "New chat" }),
      });
      if (res.ok) {
        const data = (await res.json()) as { chat?: { id: string } };
        if (data.chat?.id) {
          chatIdRef.current = data.chat.id;
          setActiveChatId(data.chat.id);
          return data.chat.id;
        }
      }
    } catch {
      // proceed statelessly if persistence fails
    }
    return null;
  };

  const { messages, setMessages, sendMessage, status, error, stop } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/chat",
      prepareSendMessagesRequest: ({ messages: outgoing, id, body }) => ({
        body: {
          ...body,
          id,
          messages: outgoing,
          chatId: chatIdRef.current,
        },
      }),
    }),
    onFinish: ({ message }) => {
      onToolsComplete();
      void fetchChatHistory();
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

  useEffect(() => {
    void fetchChatHistory();
  }, []);

  const sendUserPrompt = async (text: string) => {
    await ensureChatSession(text);
    sendMessage({ text });
  };

  const handleLoadChat = async (id: string) => {
    try {
      const res = await fetch(`/api/chats/${id}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        chat?: { id: string; messages: UIMessage[] };
      };
      if (data.chat) {
        chatIdRef.current = data.chat.id;
        setActiveChatId(data.chat.id);
        setMessages(data.chat.messages ?? []);
        setShowHistory(false);
      }
    } catch {
      // ignore load failure
    }
  };

  const handleDeleteChat = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await fetch(`/api/chats/${id}`, { method: "DELETE" });
      if (res.ok) {
        setChatHistory((prev) => prev.filter((c) => c.id !== id));
        if (activeChatId === id) {
          chatIdRef.current = null;
          setActiveChatId(null);
          setMessages([]);
        }
      }
    } catch {
      // ignore
    }
  };

  const handleStartFreshChat = () => {
    chatIdRef.current = null;
    setActiveChatId(null);
    setMessages([]);
    setShowHistory(false);
  };

  const stopHoldToSpeak = () => {
    holdingRef.current = false;
    window.removeEventListener("pointerup", stopHoldToSpeak);
    window.removeEventListener("pointercancel", stopHoldToSpeak);
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
      } catch {
        setListening(false);
      }
    } else {
      setListening(false);
    }
  };

  const startHoldToSpeak = async (e: React.PointerEvent<HTMLButtonElement>) => {
    if (isBusy || transcribing || holdingRef.current) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if pointer capture is unavailable
    }
    setVoiceError(null);
    stopSpeaking();

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setVoiceError("Microphone recording is not supported in this browser.");
      return;
    }

    holdingRef.current = true;
    holdStartRef.current = Date.now();
    window.addEventListener("pointerup", stopHoldToSpeak, { once: true });
    window.addEventListener("pointercancel", stopHoldToSpeak, { once: true });

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!holdingRef.current) {
        // User released button while permission prompt was resolving
        stream.getTracks().forEach((t) => t.stop());
        setListening(false);
        return;
      }

      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          audioChunksRef.current.push(evt.data);
        }
      };

      recorder.onstop = async () => {
        setListening(false);
        mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;

        const durationMs = Date.now() - holdStartRef.current;
        const blobType = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(audioChunksRef.current, { type: blobType });
        audioChunksRef.current = [];

        if (durationMs < 300 || blob.size < 250) {
          setVoiceError("Hold the mic button while speaking, then release to send.");
          return;
        }

        setTranscribing(true);
        try {
          const ext = blobType.includes("mp4") ? "mp4" : blobType.includes("ogg") ? "ogg" : "webm";
          const fd = new FormData();
          fd.append("audio", blob, `voice.${ext}`);
          const res = await fetch("/api/transcribe", { method: "POST", body: fd });
          const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
          if (!res.ok) {
            setVoiceError(data.error || "Could not transcribe voice. Please try again.");
            return;
          }
          const transcript = (data.text ?? "").trim();
          if (!transcript) {
            setVoiceError("No speech detected. Hold the mic and speak clearly.");
            return;
          }
          setInput("");
          void sendUserPrompt(transcript);
        } catch {
          setVoiceError("Network error while transcribing audio.");
        } finally {
          setTranscribing(false);
        }
      };

      setListening(true);
      recorder.start(150);
    } catch (err) {
      holdingRef.current = false;
      setListening(false);
      window.removeEventListener("pointerup", stopHoldToSpeak);
      window.removeEventListener("pointercancel", stopHoldToSpeak);
      const name = err instanceof DOMException ? err.name : "";
      setVoiceError(
        name === "NotAllowedError" || name === "PermissionDeniedError"
          ? "Microphone permission denied. Allow mic access in browser settings."
          : name === "NotFoundError"
            ? "No microphone detected on this device."
            : "Could not start microphone. Please check permissions.",
      );
    }
  };

  const isBusy = status === "submitted" || status === "streaming";

  useEffect(() => {
    if (externalMessage && !isBusy) {
      void sendUserPrompt(externalMessage);
      onClearExternalMessage();
    }
  }, [externalMessage, isBusy]);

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
    void sendUserPrompt(trimmed);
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
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleStartFreshChat}
            title="Start a new chat"
            className="inline-flex items-center gap-1 rounded-full border border-[#E7E4DC] bg-[#FAF8F4] px-2.5 py-1 text-[11px] font-medium text-[#5C5852] transition-colors hover:bg-[#F4F1EA] hover:text-[#141413]"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New chat</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !showHistory;
              setShowHistory(next);
              if (next) void fetchChatHistory();
            }}
            title="Saved chat history"
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              showHistory
                ? "border-[#141413] bg-[#141413] text-white"
                : "border-[#E7E4DC] bg-[#FAF8F4] text-[#5C5852] hover:bg-[#F4F1EA]"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">History</span>
            {chatHistory.length > 0 && (
              <span className="rounded-full bg-black/10 px-1.5 text-[10px] tabular-nums">
                {chatHistory.length}
              </span>
            )}
          </button>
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
      {showHistory && (
        <div className="absolute inset-y-0 right-0 top-[53px] z-20 flex w-72 flex-col border-l border-[#E7E4DC] bg-white/95 shadow-xl backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-[#E7E4DC] px-3.5 py-2.5">
            <span className="font-display text-xs font-bold uppercase tracking-wider text-[#5C5852]">
              Saved Chats
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleStartFreshChat}
                className="inline-flex items-center gap-1 rounded-full bg-[#174C3A] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#123D2E]"
              >
                <MessageSquarePlus className="h-3 w-3" /> New
              </button>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                aria-label="Close history"
                className="rounded-lg p-1 text-[#8A847A] hover:bg-[#F4F1EA] hover:text-[#141413]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-2.5">
            {loadingHistory ? (
              <p className="py-6 text-center text-xs text-[#8A847A]">Loading chats...</p>
            ) : chatHistory.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#8A847A]">
                No saved chats yet. Your conversations are saved automatically.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {chatHistory.map((c) => (
                  <li key={c.id}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => handleLoadChat(c.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") void handleLoadChat(c.id);
                      }}
                      className={`group flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                        activeChatId === c.id
                          ? "border-[#FF5A1F]/40 bg-[#FFF1EB]"
                          : "border-[#E7E4DC] bg-[#FAF8F4]/70 hover:bg-[#F4F1EA]"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-[#141413]">
                          {c.title}
                        </div>
                        <div className="text-[10px] text-[#8A847A] tabular-nums">
                          {c.messageCount} msgs · {new Date(c.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteChat(c.id, e)}
                        title="Delete chat"
                        className="rounded-lg p-1 text-[#8A847A] opacity-70 hover:bg-red-50 hover:text-red-600 group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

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
                  onClick={() => void sendUserPrompt(card.prompt)}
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
                      <ReactMarkdown disallowedElements={["img"]}>{combinedText}</ReactMarkdown>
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
        {statusUpdates.length > 0 && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[#174C3A]/20 bg-[#EBF5EE] px-3 py-2 text-xs text-[#174C3A]">
            <span className="truncate font-medium">
              {statusUpdates[statusUpdates.length - 1].restaurantName}:{" "}
              <strong className="uppercase">
                {statusUpdates[statusUpdates.length - 1].status.replace(/_/g, " ")}
              </strong>{" "}
              · ~{statusUpdates[statusUpdates.length - 1].etaMin}m
            </span>
            {onOpenCartTab && (
              <button
                type="button"
                onClick={onOpenCartTab}
                className="shrink-0 rounded-full bg-[#174C3A] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#123D2E]"
              >
                Track
              </button>
            )}
          </div>
        )}
        {voiceError && (
          <div className="mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {voiceError}
          </div>
        )}
        {listening && (
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-[#FF5A1F]/30 bg-[#FFF1EB] px-3 py-2 text-xs font-medium text-[#E54912]">
            <span className="h-2 w-2 animate-ping rounded-full bg-[#FF5A1F]" />
            <span>Recording… release the mic button to send.</span>
          </div>
        )}
        {transcribing && (
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-[#E7E4DC] bg-white px-3 py-2 text-xs font-medium text-[#5C5852]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#FF5A1F]" />
            <span>Transcribing your voice order…</span>
          </div>
        )}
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
                  onClick={() => void sendUserPrompt(chip.text)}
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
            disabled={isBusy || transcribing}
            title="Hold to speak"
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
