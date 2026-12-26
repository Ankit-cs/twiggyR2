"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, ArrowRight } from "lucide-react";

const INTRO_KEY = "safegig_intro_seen_v1";

export function OpeningIntro() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (!sessionStorage.getItem(INTRO_KEY)) {
        setVisible(true);
        const timer = setTimeout(() => {
          sessionStorage.setItem(INTRO_KEY, "1");
          setVisible(false);
        }, 2200);
        return () => clearTimeout(timer);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    try {
      sessionStorage.setItem(INTRO_KEY, "1");
    } catch {
      // Ignore
    }
    setVisible(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161614]/95 backdrop-blur-sm p-6 animate-in fade-in duration-300">
      <div className="max-w-md w-full rounded-2xl border border-[#D8CBB3]/20 bg-[#1E1E1C] p-8 text-center space-y-4 shadow-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#2F6BFF]/15 border border-[#2F6BFF]/40">
          <ShieldCheck className="h-6 w-6 text-[#2F6BFF]" />
        </div>
        <div className="space-y-1.5">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9C9281]">
            100% ON-DEVICE · ZERO CLOUD KEYS
          </p>
          <h2 className="text-2xl font-semibold tracking-tight text-[#EFE7D8]">
            SafeGig Studio
          </h2>
          <p className="text-xs text-[#9C9281]">
            Evidence-grounded scoping, voice dictation, and client portals—running locally.
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#2F6BFF] hover:bg-[#2458DC] px-4 py-2 text-xs font-semibold text-white cursor-pointer transition-colors"
        >
          Enter Studio
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
