"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, Volume2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

interface VoiceInputBarProps {
  onTranscriptReady: (text: string) => void;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const DEMO_VOICE_NOTE =
  "[Voice Note]: Hey! Reaching out from Horizon Labs. We need a 4-page SaaS marketing site with interactive pricing, Stripe checkout, and blog CMS. Target launch is May 20 and fixed budget is $4,500. Important: Please make sure mobile Lighthouse score is above 90. We will provide all brand copy and Figma assets.";

export function VoiceInputBar({ onTranscriptReady }: VoiceInputBarProps) {
  const [recording, setRecording] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [interimText, setInterimText] = useState("");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const activeRef = useRef(false);
  const accumulatedFinalRef = useRef("");
  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);

  const cleanupAudio = () => {
    cancelAnimationFrame(rafRef.current);
    setMicLevel(0);
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      activeRef.current = false;
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      cleanupAudio();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const startVoiceCapture = async () => {
    setVoiceError(null);
    accumulatedFinalRef.current = "";
    setInterimText("");

    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceError("Microphone capture is not supported in this browser.");
      return;
    }

    try {
      // 1. Sequential microphone acquisition first to prevent SpeechRecognition mic lock
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // 2. Web Audio AnalyserNode level meter
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          if (!activeRef.current) return;
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length;
          setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
          rafRef.current = requestAnimationFrame(tick);
        };
        activeRef.current = true;
        rafRef.current = requestAnimationFrame(tick);
      } else {
        activeRef.current = true;
      }

      // 3. MediaRecorder fallback playback
      chunksRef.current = [];
      if (typeof MediaRecorder !== "undefined") {
        const mr = new MediaRecorder(stream);
        mediaRecorderRef.current = mr;
        mr.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        mr.onstop = () => {
          if (chunksRef.current.length > 0) {
            const blob = new Blob(chunksRef.current, { type: mr.mimeType || "audio/webm" });
            setAudioUrl((prev) => {
              if (prev) URL.revokeObjectURL(prev);
              return URL.createObjectURL(blob);
            });
          }
        };
        mr.start();
      }

      // 4. Continuous SpeechRecognition with auto-restart on silence
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstance;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
      };
      const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

      if (SpeechRec) {
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = "en-US";

        rec.onresult = (event) => {
          let interim = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            if (res.isFinal) {
              accumulatedFinalRef.current += `${res[0].transcript.trim()} `;
            } else {
              interim += res[0].transcript;
            }
          }
          setInterimText(interim);
        };

        rec.onerror = (ev) => {
          if (ev.error !== "no-speech" && ev.error !== "aborted") {
            setVoiceError(`Speech recognition: ${ev.error}`);
          }
        };

        rec.onend = () => {
          if (activeRef.current) {
            try {
              rec.start();
            } catch {
              // ignore restart race
            }
          }
        };

        recRef.current = rec;
        rec.start();
      }

      setRecording(true);
    } catch (err) {
      activeRef.current = false;
      cleanupAudio();
      setVoiceError(err instanceof Error ? err.message : "Microphone permission denied.");
    }
  };

  const stopVoiceCapture = () => {
    activeRef.current = false;
    setRecording(false);

    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }

    // Wait briefly so final SpeechRecognition syllables flush cleanly
    setTimeout(() => {
      cleanupAudio();
      const combined = `${accumulatedFinalRef.current} ${interimText}`.trim();
      setInterimText("");
      if (combined) {
        onTranscriptReady(`[Voice Note]: ${combined}`);
      }
    }, 350);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-[#D8CBB3]/14 bg-[#161614] px-2.5 py-1.5 text-xs">
      {!recording ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => void startVoiceCapture()}
          className="h-7 gap-1.5 px-2 text-xs text-[#EFE7D8] hover:bg-[#2C2C28]"
        >
          <Mic className="h-3.5 w-3.5 text-[#2F6BFF]" />
          Voice Dictate
        </Button>
      ) : (
        <Button
          type="button"
          size="sm"
          onClick={stopVoiceCapture}
          className="h-7 gap-1.5 bg-[#EF4444] hover:bg-[#DC2626] px-2.5 text-xs text-white"
        >
          <Square className="h-3 w-3 fill-current" />
          Stop &amp; Parse
        </Button>
      )}

      {recording && (
        <div className="flex items-center gap-2">
          <div className="h-2 w-20 overflow-hidden rounded-full bg-[#2C2C28]">
            <div
              className="h-full bg-[#22C55E] transition-all duration-75"
              style={{ width: `${Math.max(8, micLevel)}%` }}
            />
          </div>
          <span className="font-mono text-[10px] text-[#86EFAC]">{micLevel}%</span>
        </div>
      )}

      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={() => onTranscriptReady(DEMO_VOICE_NOTE)}
        className="h-7 gap-1 px-2 text-[11px] text-[#D8CBB3] hover:bg-[#2C2C28]"
      >
        <Sparkles className="h-3 w-3 text-[#F59E0B]" />
        Demo Voice
      </Button>

      {audioUrl && !recording && (
        <div className="flex items-center gap-1.5 ml-auto">
          <Volume2 className="h-3.5 w-3.5 text-[#9C9281]" />
          <audio controls src={audioUrl} className="h-7 max-w-[180px]" />
        </div>
      )}

      {voiceError && (
        <span className="text-[11px] text-[#FCA5A5]">{voiceError}</span>
      )}
    </div>
  );
}
