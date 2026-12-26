"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { TwiggyNav } from "@/components/TwiggyNav";
import { ConstraintProof } from "@/components/ConstraintProof";
import { useTwiggy } from "@/context/TwiggyContext";
import { twiggyApi } from "@/lib/twiggyApi";
import { ChatMessage, OrderStatus, ToolTrace } from "@/types/twiggy";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Mic,
  MicOff,
  Send,
  ShoppingBag,
  Sparkles,
  Trash2,
  Volume2,
  XCircle,
} from "lucide-react";

const QUICK_PROMPTS_EN = [
  "Order something spicy under ₹300 in 30 mins",
  "South Indian veg under ₹400",
  "Light Jain lunch",
  "Something nice",
  "Make it two",
  "Swap for something less spicy",
  "My usual",
  "Yes",
];

const QUICK_PROMPTS_HINGLISH = [
  "Kuch teekha veg mangwa do 300 ke andar",
  "Bina pyaz lehsun Jain khana 400 ke andar",
  "Kuch achha mangwa do",
  "Do kar do",
  "Kam mirchi wala swap kar do",
  "Wahi mangwa do",
  "Haan kar do",
];

const ORDER_STEPS: OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

function normalizeIndianVoiceTranscript(raw: string): string {
  return raw
    .replace(/\b(tika|teeka|tikha)\b/gi, "teekha")
    .replace(/\b(panir|paneerh)\b/gi, "paneer")
    .replace(/\b(bina pyar|bina pyas|bina piaz)\b/gi, "bina pyaz")
    .replace(/\b(lasan|lahsun|lehsan)\b/gi, "lehsun")
    .replace(/\b(k under|ke under|k andar)\b/gi, "ke andar")
    .replace(/\b(han kar do|haan kardo|han kardo)\b/gi, "haan kar do")
    .replace(/\b(do kardo)\b/gi, "do kar do")
    .replace(/\s+/g, " ")
    .trim();
}

function renderFormattedText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-extrabold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-black/10 px-1.5 py-0.5 font-mono text-xs font-semibold"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function GenieWorkspacePage() {
  const router = useRouter();
  const {
    token,
    user,
    cart,
    preview,
    activeOrder,
    loading,
    refreshCart,
    refreshOrders,
    setPreview,
    setActiveOrder,
  } = useTwiggy();

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Namaste! I'm **Genie**, your Twiggy AI concierge.\nTell me what you're craving in **English or Hinglish** — I'll automatically enforce your **diet, allergens, budget, and delivery ETA**.\n\nTry: `something spicy under ₹300 in 30 mins` or `kuch teekha veg 350 ke andar`.",
      createdAt: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceOut, setVoiceOut] = useState(false);
  const [haanjiMode, setHaanjiMode] = useState(false);
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [voiceHint, setVoiceHint] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const finalTranscriptRef = useRef<string>("");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const cloudSttRef = useRef<boolean>(false);

  // Persist Genie chat history per user in localStorage
  useEffect(() => {
    if (!user?.id || typeof window === "undefined") return;
    try {
      const saved = localStorage.getItem(`twiggy_chat_${user.id}`);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        }
      }
    } catch {
      // ignore corrupted history
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id || typeof window === "undefined" || messages.length === 0) return;
    try {
      localStorage.setItem(`twiggy_chat_${user.id}`, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore quota errors
    }
  }, [user?.id, messages]);

  useEffect(() => {
    fetch("/api/speech")
      .then((r) => r.json())
      .then((d: { cloudSttAvailable?: boolean }) => {
        cloudSttRef.current = Boolean(d.cloudSttAvailable);
      })
      .catch(() => {});

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      // Preload voices so en-IN / hi-IN voices are available on first speak()
      window.speechSynthesis.getVoices();
      const onVoices = () => window.speechSynthesis.getVoices();
      window.speechSynthesis.addEventListener?.("voiceschanged", onVoices);
      return () => window.speechSynthesis.removeEventListener?.("voiceschanged", onVoices);
    }
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const speak = (text: string, force = false) => {
    if ((!voiceOut && !force) || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    // Haanji style: strip markdown, emojis, URLs so TTS reads cleanly
    const clean = text
      .replace(/https?:\/\/\S+/g, "")
      .replace(/[*_`#⚠️]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!clean) return;
    const utter = new SpeechSynthesisUtterance(clean);
    const voices = window.speechSynthesis.getVoices();
    const preferredVoice =
      voices.find((v) => /heera|ravi|aditi|neerja|prabhat|google.*india|google.*hindi/i.test(v.name)) ||
      voices.find((v) => v.lang === (haanjiMode ? "hi-IN" : "en-IN")) ||
      voices.find((v) => v.lang.endsWith("-IN"));
    if (preferredVoice) utter.voice = preferredVoice;
    utter.lang = haanjiMode ? "hi-IN" : "en-IN";
    utter.rate = 0.98;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
  };

  const toggleVoiceInput = async () => {
    if (typeof window === "undefined") return;
    setActionMsg(null);

    // Stop active recording / recognition if already listening
    if (listening) {
      recognitionRef.current?.stop();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      setListening(false);
      setVoiceHint(null);
      return;
    }

    // Prefer Cloud Whisper/Sarvam if GROQ_API_KEY or SARVAM_API_KEY is configured (best Indian/Hinglish accuracy)
    if (cloudSttRef.current && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        const chunks: BlobPart[] = [];
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: "audio/webm" });
          if (blob.size < 500) return;
          setVoiceHint("Transcribing Indian accent...");
          const form = new FormData();
          form.append("audio", blob, "voice.webm");
          form.append("language", haanjiMode ? "hinglish" : "en");
          try {
            const res = await fetch("/api/speech", { method: "POST", body: form });
            const json = (await res.json()) as { transcript?: string };
            const text = normalizeIndianVoiceTranscript(json.transcript || "");
            if (text) {
              await sendMessage(text);
            } else {
              setActionMsg("Didn't catch any words. Please try speaking closer to the mic.");
            }
          } finally {
            setVoiceHint(null);
          }
        };
        setListening(true);
        setVoiceHint("Listening (Cloud Indian STT)... click mic again when done.");
        recorder.start();
        return;
      } catch {
        // Fall through to browser Web Speech API
      }
    }

    const SpeechRecognition =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setActionMsg("Speech recognition is not supported in this browser (use Chrome/Edge) or add GROQ_API_KEY.");
      return;
    }

    finalTranscriptRef.current = "";
    const recognition = new (SpeechRecognition as new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: (e: {
        resultIndex: number;
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
      }) => void;
      onerror: (e: { error: string }) => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    })();

    recognition.lang = haanjiMode ? "hi-IN" : "en-IN";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;

    recognition.onresult = (e) => {
      let interim = "";
      let finalChunk = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const t = res?.[0]?.transcript || "";
        if (res.isFinal) {
          finalChunk += t + " ";
        } else {
          interim += t;
        }
      }
      if (finalChunk) {
        finalTranscriptRef.current = normalizeIndianVoiceTranscript(
          `${finalTranscriptRef.current} ${finalChunk}`
        );
      }
      const previewText = normalizeIndianVoiceTranscript(
        `${finalTranscriptRef.current} ${interim}`
      );
      if (previewText) {
        setInput(previewText);
        setVoiceHint(`Hearing: "${previewText}"`);
      }
    };

    recognition.onerror = (e) => {
      setListening(false);
      setVoiceHint(null);
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        setActionMsg("Microphone permission blocked. Allow mic access in your browser address bar.");
      } else if (e.error === "no-speech") {
        setActionMsg("No speech detected. Speak right after clicking the mic.");
      } else {
        setActionMsg(`Voice error (${e.error}). Try Chrome/Edge or add GROQ_API_KEY for Whisper.`);
      }
    };

    recognition.onend = () => {
      setListening(false);
      setVoiceHint(null);
      const captured = finalTranscriptRef.current.trim();
      finalTranscriptRef.current = "";
      if (captured) {
        void sendMessage(captured);
      }
    };

    recognitionRef.current = recognition;
    setListening(true);
    setVoiceHint(
      haanjiMode
        ? "Listening (hi-IN Hinglish)... speak now"
        : "Listening (en-IN Indian English)... speak now"
    );
    try {
      recognition.start();
    } catch {
      setListening(false);
      setVoiceHint(null);
      setActionMsg("Could not start microphone. Check browser mic permissions.");
    }
  };

  const sendMessage = async (textToSend?: string) => {
    const query = (textToSend ?? input).trim();
    if (!query || !token || sending) return;

    setInput("");
    setActionMsg(null);
    setSending(true);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: query,
      createdAt: new Date().toISOString(),
    };
    const assistantId = `a-${Date.now()}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      toolTraces: [],
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);

    let finalContent = "";
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          message: query,
          lastConfirmationId: preview?.confirmation_id,
          requiresHighValue: preview?.requires_high_value_confirmation,
          language: haanjiMode ? "hinglish" : "en",
        }),
      });

      if (!res.body) throw new Error("No response stream");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.type === "plan") {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, plan: ev.plan } : m))
            );
          } else if (ev.type === "review") {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, review: ev.review } : m))
            );
          } else if (ev.type === "tool_call") {
            const trace: ToolTrace = {
              id: ev.id,
              tool: ev.tool,
              args: ev.args || {},
              result: null,
              durationMs: 0,
            };
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, toolTraces: [...(m.toolTraces || []), trace] }
                  : m
              )
            );
          } else if (ev.type === "tool_result") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      toolTraces: (m.toolTraces || []).map((t) =>
                        t.id === ev.id
                          ? {
                              ...t,
                              result: ev.result,
                              isError: ev.isError,
                              durationMs: ev.durationMs,
                            }
                          : t
                      ),
                    }
                  : m
              )
            );
          } else if (ev.type === "preview") {
            setPreview(ev.preview);
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, preview: ev.preview } : m))
            );
            await refreshCart();
          } else if (ev.type === "order_placed") {
            setPreview(null);
            setActiveOrder(ev.order);
            await refreshCart();
            await refreshOrders();
          } else if (ev.type === "text_delta") {
            finalContent += ev.delta;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: m.content + ev.delta } : m
              )
            );
          }
        }
      }
      await refreshCart();
      if (finalContent) speak(finalContent);
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content:
                  m.content ||
                  `Error: ${err instanceof Error ? err.message : "Failed to reach Genie"}`,
              }
            : m
        )
      );
    } finally {
      setSending(false);
    }
  };

  const handleConfirmOrder = async (confirmHighValue = false) => {
    if (!token) return;
    setActionMsg(null);
    try {
      let currentPreview = preview;
      if (!currentPreview) {
        currentPreview = await twiggyApi.previewOrder(token);
        setPreview(currentPreview);
      }
      if (currentPreview.requires_high_value_confirmation && !confirmHighValue) {
        setActionMsg(
          `Order total ₹${currentPreview.total_inr} exceeds ₹2,000. Click "Confirm High Value (>₹2,000)" to proceed.`
        );
        return;
      }
      const res = await twiggyApi.placeOrder(
        token,
        currentPreview.confirmation_id,
        confirmHighValue
      );
      setPreview(null);
      setActiveOrder(res.order);
      await refreshCart();
      await refreshOrders();
      setActionMsg(`Order ${res.order.id} placed!`);
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Order failed");
    }
  };

  const handleCancelActiveOrder = async () => {
    if (!token || !activeOrder) return;
    setActionMsg(null);
    try {
      const res = await twiggyApi.cancelOrder(token, activeOrder.id, "Cancelled from Genie UI");
      setActiveOrder(res.order);
      await refreshOrders();
      setActionMsg(`Order ${res.order.id} cancelled.`);
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Could not cancel order");
    }
  };

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F5EE] text-sm font-bold text-[#005C47]">
        Loading Twiggy Genie...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F5EE] text-[#141414]">
      <TwiggyNav />

      <div className="mx-auto grid w-full max-w-7xl flex-1 gap-6 px-4 py-6 pb-20 sm:px-6 md:pb-6 lg:grid-cols-12">
        {/* Left: Genie Streaming Chat */}
        <section className="flex h-[calc(100vh-7.5rem)] flex-col overflow-hidden rounded-3xl border border-black/10 bg-white shadow-sm lg:col-span-7 xl:col-span-8">
          <div className="flex items-center justify-between border-b border-black/10 bg-[#005C47] px-5 py-3.5 text-white">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E0F354] text-[#141414]">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <h1 className="text-sm font-black tracking-wide">GENIE ORDERING AGENT</h1>
                <p className="text-[11px] text-white/75">
                  Connected to Go `/mcp` · {user.city} · {user.diet.toUpperCase()}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const welcome: ChatMessage = {
                    id: "welcome",
                    role: "assistant",
                    content:
                      "Namaste! I'm **Genie**, your Twiggy AI concierge.\nTell me what you're craving in **English or Hinglish** — I'll automatically enforce your **diet, allergens, budget, and delivery ETA**.\n\nTry: `something spicy under ₹300 in 30 mins` or `kuch teekha veg 350 ke andar`.",
                    createdAt: new Date().toISOString(),
                  };
                  setMessages([welcome]);
                  if (user?.id) localStorage.removeItem(`twiggy_chat_${user.id}`);
                }}
                className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white hover:bg-white/25"
              >
                New Chat
              </button>
              <button
                type="button"
                onClick={() => setHaanjiMode((v) => !v)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                  haanjiMode
                    ? "bg-[#E0F354] text-[#141414]"
                    : "bg-white/15 text-white hover:bg-white/25"
                }`}
              >
                {haanjiMode ? "Haanji: Hinglish" : "English"}
              </button>
              <button
                type="button"
                onClick={() => setVoiceOut((v) => !v)}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition ${
                  voiceOut ? "bg-[#E0F354] text-[#141414]" : "bg-white/15 text-white"
                }`}
              >
                <Volume2 className="h-3.5 w-3.5" />
                {voiceOut ? "Voice On" : "Voice Off"}
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.role === "user" ? "items-end" : "items-start"
                }`}
              >
                {m.plan && (
                  <div className="mb-1.5 rounded-full bg-[#005C47]/10 px-3 py-0.5 font-mono text-[10px] font-bold text-[#005C47]">
                    {m.plan}
                  </div>
                )}
                {m.toolTraces && m.toolTraces.length > 0 && (
                  <div className="mb-2 w-full max-w-xl space-y-1.5">
                    {m.toolTraces.map((t) => {
                      const open = Boolean(expandedTools[t.id]);
                      return (
                        <div
                          key={t.id}
                          className="overflow-hidden rounded-xl border border-[#005C47]/20 bg-[#F7F5EE] text-xs"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedTools((prev) => ({
                                ...prev,
                                [t.id]: !open,
                              }))
                            }
                            className="flex w-full items-center justify-between px-3 py-2 font-mono font-semibold text-[#005C47]"
                          >
                            <span className="flex items-center gap-1.5">
                              {open ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                              MCP · {t.tool}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                t.isError
                                  ? "bg-red-100 text-red-700"
                                  : "bg-[#E0F354] text-[#141414]"
                              }`}
                            >
                              {t.durationMs ? `${t.durationMs}ms` : "running..."}
                            </span>
                          </button>
                          {open && (
                            <div className="border-t border-black/10 bg-white p-3 font-mono text-[11px] text-[#141414]">
                              <div className="font-bold text-[#5C5B55]">Args:</div>
                              <pre className="mt-1 overflow-x-auto whitespace-pre-wrap">
                                {JSON.stringify(t.args, null, 2)}
                              </pre>
                              {t.result !== null && (
                                <>
                                  <div className="mt-2 font-bold text-[#5C5B55]">Result:</div>
                                  <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap">
                                    {JSON.stringify(t.result, null, 2)}
                                  </pre>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div
                  className={`max-w-xl rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-[#FD550A] font-medium text-white"
                      : "border border-black/10 bg-[#F7F5EE] text-[#141414]"
                  }`}
                >
                  {m.content ? renderFormattedText(m.content) : sending ? "Thinking..." : ""}
                </div>
                {m.review && (
                  <div className="mt-1 rounded-full bg-[#E0F354] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#005C47]">
                    {m.review}
                  </div>
                )}
                {m.preview && preview?.confirmation_id === m.preview.confirmation_id && (
                  <div className="mt-2 w-full max-w-xl rounded-2xl border border-[#005C47]/25 bg-white p-3.5 shadow-sm">
                    <div className="flex items-center justify-between text-xs font-black text-[#005C47]">
                      <span>Order Preview · {m.preview.restaurant_name}</span>
                      <span>₹{m.preview.total_inr} · {m.preview.eta_minutes}m</span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#5C5B55]">
                      {m.preview.items.map((i) => `${i.name} ×${i.quantity}`).join(", ")}
                    </p>
                    <div className="mt-2.5 flex gap-2">
                      {m.preview.requires_high_value_confirmation ? (
                        <button
                          type="button"
                          onClick={() => handleConfirmOrder(true)}
                          className="rounded-full bg-[#FD550A] px-4 py-1.5 text-[11px] font-black uppercase text-white hover:bg-[#E04704]"
                        >
                          Confirm High Value (&gt;₹2,000) &amp; Place Order
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleConfirmOrder(false)}
                          className="rounded-full bg-[#FD550A] px-4 py-1.5 text-[11px] font-black uppercase text-white hover:bg-[#E04704]"
                        >
                          Yes, Place Order · ₹{m.preview.total_inr}
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {m.role === "assistant" && m.content && (
                  <button
                    type="button"
                    onClick={() => speak(m.content, true)}
                    className="mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold text-[#005C47] hover:bg-[#E0F354]/60"
                  >
                    <Volume2 className="h-3 w-3" />
                    Listen
                  </button>
                )}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {/* Quick Prompts */}
          {voiceHint && (
            <div className="border-t border-black/10 bg-[#E0F354]/60 px-4 py-1.5 text-xs font-bold text-[#005C47]">
              {voiceHint}
            </div>
          )}
          <div className="flex gap-2 overflow-x-auto border-t border-black/10 bg-[#F7F5EE]/70 px-4 py-2.5">
            {(haanjiMode ? QUICK_PROMPTS_HINGLISH : QUICK_PROMPTS_EN).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => sendMessage(p)}
                disabled={sending}
                className="shrink-0 rounded-full border border-[#005C47]/25 bg-white px-3 py-1 text-xs font-semibold text-[#005C47] transition hover:bg-[#E0F354] hover:text-[#141414] disabled:opacity-50"
              >
                {p}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2 border-t border-black/10 bg-white p-3"
          >
            <button
              type="button"
              onClick={toggleVoiceInput}
              title="Voice Input (Hinglish / English)"
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition ${
                listening
                  ? "bg-[#FD550A] text-white animate-pulse"
                  : "bg-[#F7F5EE] text-[#005C47] hover:bg-[#E0F354]"
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder='Ask Genie: "something spicy under ₹300 in 30 mins"'
              className="flex-1 rounded-full border border-black/15 bg-[#F7F5EE]/70 px-4 py-2.5 text-sm outline-none focus:border-[#FD550A]"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="flex h-10 items-center gap-1.5 rounded-full bg-[#FD550A] px-5 text-xs font-black uppercase tracking-wide text-white transition hover:bg-[#E04704] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </form>
        </section>

        {/* Right: Live Cart Panel + Live SSE Order Tracker */}
        <aside className="flex flex-col gap-5 lg:col-span-5 xl:col-span-4">
          {actionMsg && (
            <div className="rounded-2xl border border-[#005C47]/25 bg-[#E0F354] px-4 py-3 text-xs font-bold text-[#141414]">
              {actionMsg}
            </div>
          )}

          {/* Live Cart Panel */}
          <div className="rounded-3xl border border-black/10 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-[#FD550A]" />
                <h2 className="text-sm font-black uppercase tracking-wider">Live Cart</h2>
              </div>
              {cart && cart.items.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!token) return;
                    await twiggyApi.clearCart(token);
                    setPreview(null);
                    await refreshCart();
                  }}
                  className="flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </div>

            {!cart || cart.items.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-[#F7F5EE] p-4 text-center text-xs font-medium text-[#5C5B55]">
                Your cart is empty. Ask Genie to add safe dishes!
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-[#005C47]">
                  <span>{cart.restaurant_name}</span>
                  <span>ETA ~{cart.eta_minutes} min</span>
                </div>

                <div className="divide-y divide-black/10">
                  {cart.items.map((item) => (
                    <div key={item.dish_id} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <p className="font-bold">{item.name}</p>
                        <p className="text-xs text-[#5C5B55]">
                          ₹{item.price} × {item.quantity}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            if (!token) return;
                            await twiggyApi.updateCartItem(token, item.dish_id, item.quantity - 1);
                            setPreview(null);
                            await refreshCart();
                          }}
                          className="h-6 w-6 rounded-full bg-[#F7F5EE] text-xs font-bold"
                        >
                          -
                        </button>
                        <span className="w-5 text-center text-xs font-bold">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!token) return;
                            await twiggyApi.updateCartItem(token, item.dish_id, item.quantity + 1);
                            setPreview(null);
                            await refreshCart();
                          }}
                          className="h-6 w-6 rounded-full bg-[#F7F5EE] text-xs font-bold"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-1 border-t border-black/10 pt-3 text-xs">
                  <div className="flex justify-between text-[#5C5B55]">
                    <span>Subtotal</span>
                    <span>₹{cart.subtotal_inr}</span>
                  </div>
                  <div className="flex justify-between text-[#5C5B55]">
                    <span>GST (5%)</span>
                    <span>₹{cart.tax_inr}</span>
                  </div>
                  <div className="flex justify-between text-[#5C5B55]">
                    <span>Delivery Fee</span>
                    <span>₹{cart.delivery_fee_inr}</span>
                  </div>
                  <div className="flex justify-between pt-1 text-sm font-black">
                    <span>Total</span>
                    <span>₹{cart.total_inr}</span>
                  </div>
                </div>

                {cart.budget_ceiling_inr ? (
                  <div className="rounded-xl bg-[#005C47]/10 px-3 py-1.5 text-[11px] font-bold text-[#005C47]">
                    Tightened Budget Ceiling Active: ₹{cart.budget_ceiling_inr}
                  </div>
                ) : null}

                {cart.exceeds_user_budget && (
                  <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                    Exceeds your budget of ₹{cart.budget_ceiling_inr || user.budget}.
                  </div>
                )}

                {preview && (
                  <div className="space-y-2">
                    <div className="rounded-xl border border-[#005C47]/20 bg-[#F7F5EE] px-3 py-2 text-[11px] font-mono">
                      <div className="font-bold text-[#005C47]">Confirmation ID Ready</div>
                      <div className="truncate text-[#5C5B55]">{preview.confirmation_id}</div>
                    </div>
                    <ConstraintProof
                      rows={[
                        {
                          label: "Diet",
                          detail: user.diet.toUpperCase(),
                          status: "pass",
                        },
                        {
                          label: "Allergens",
                          detail: user.allergens.length
                            ? `No ${user.allergens.join(", ")}`
                            : "None",
                          status: "pass",
                        },
                        {
                          label: "True Total",
                          detail: `₹${preview.total_inr} (incl. ₹${preview.tax_inr} GST + ₹${preview.delivery_fee_inr} del)`,
                          status: preview.budget_warning ? "warn" : "pass",
                        },
                        {
                          label: "Delivery ETA",
                          detail: `${preview.eta_minutes} mins`,
                          status: "pass",
                        },
                      ]}
                    />
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-1">
                  {!preview ? (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!token) return;
                        try {
                          const p = await twiggyApi.previewOrder(token);
                          setPreview(p);
                        } catch (err) {
                          setActionMsg(err instanceof Error ? err.message : "Preview failed");
                        }
                      }}
                      className="w-full rounded-full bg-[#005C47] py-2.5 text-xs font-black uppercase tracking-wide text-white hover:bg-[#004535]"
                    >
                      Preview Order
                    </button>
                  ) : preview.requires_high_value_confirmation ? (
                    <button
                      type="button"
                      onClick={() => handleConfirmOrder(true)}
                      className="w-full rounded-full bg-[#FD550A] py-2.5 text-xs font-black uppercase tracking-wide text-white hover:bg-[#E04704]"
                    >
                      Confirm High Value (&gt;₹2,000) & Place Order
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleConfirmOrder(false)}
                      className="w-full rounded-full bg-[#FD550A] py-2.5 text-xs font-black uppercase tracking-wide text-white hover:bg-[#E04704]"
                    >
                      Yes, Place Order · ₹{preview.total_inr}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Live Order Tracker (G3 SSE) */}
          {activeOrder && (
            <div className="rounded-3xl border border-black/10 bg-[#005C47] p-5 text-white shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#E0F354]">
                    Live SSE Tracker
                  </span>
                  <h3 className="text-sm font-black">{activeOrder.id}</h3>
                  <p className="text-xs text-white/80">
                    {activeOrder.restaurant_name} · ₹{activeOrder.total_inr}
                  </p>
                </div>
                <span className="rounded-full bg-[#E0F354] px-3 py-1 text-[11px] font-black text-[#141414]">
                  {activeOrder.status}
                </span>
              </div>

              <div className="mt-4 space-y-2">
                {ORDER_STEPS.map((step) => {
                  const idx = ORDER_STEPS.indexOf(step);
                  const currentIdx = ORDER_STEPS.indexOf(activeOrder.status);
                  const done = activeOrder.status !== "CANCELLED" && currentIdx >= idx;
                  return (
                    <div key={step} className="flex items-center gap-2 text-xs">
                      <CheckCircle2
                        className={`h-4 w-4 ${
                          done ? "text-[#E0F354]" : "text-white/25"
                        }`}
                      />
                      <span className={done ? "font-bold text-white" : "text-white/45"}>
                        {step.replace(/_/g, " ")}
                      </span>
                    </div>
                  );
                })}
              </div>

              {(activeOrder.status === "PLACED" || activeOrder.status === "ACCEPTED") && (
                <button
                  type="button"
                  onClick={handleCancelActiveOrder}
                  className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-full bg-white/15 py-2 text-xs font-bold text-white hover:bg-white/25"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Cancel Order
                </button>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
