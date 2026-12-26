"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTwiggy } from "@/context/TwiggyContext";
import { ArrowRight, Mic, ShieldCheck, Sparkles, Terminal, Zap } from "lucide-react";

export default function LandingPage() {
  const router = useRouter();
  const { user, createQuickEvalSession } = useTwiggy();
  const [busy, setBusy] = useState(false);

  const handleInstantDemo = async () => {
    setBusy(true);
    try {
      await createQuickEvalSession({
        diet: "veg",
        allergens: ["peanuts"],
        city: "Bengaluru",
        budget: 500,
      });
      router.push("/app");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5EE] text-[#141414] citrus-grid-bg">
      {/* Top Bar */}
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FD550A] font-black text-white shadow-sm">
            TG
          </span>
          <span className="text-lg font-black tracking-tight">TWIGGY GENIE</span>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="rounded-full border border-black/15 bg-white px-4 py-2 text-sm font-semibold hover:bg-black/5"
          >
            {user ? "Switch Profile" : "Sign In"}
          </Link>
          {user ? (
            <Link
              href="/app"
              className="rounded-full bg-[#005C47] px-5 py-2 text-sm font-bold text-white hover:bg-[#004535]"
            >
              Open Genie →
            </Link>
          ) : (
            <button
              onClick={handleInstantDemo}
              disabled={busy}
              className="rounded-full bg-[#FD550A] px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-[#E04704] disabled:opacity-60"
            >
              {busy ? "Starting..." : "Try Demo Now"}
            </button>
          )}
        </div>
      </header>

      {/* Citrus Hero Card */}
      <main className="mx-auto max-w-7xl px-6 pb-20 pt-4">
        <div className="relative overflow-hidden rounded-[28px] bg-[#FD550A] p-8 text-white shadow-xl sm:p-14">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#005C47] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#E0F354]">
                <Sparkles className="h-3.5 w-3.5" />
                6 Cities · 120 Restaurants · 3,000 Dishes
              </div>

              <h1 className="mt-5 text-5xl font-black leading-[0.95] tracking-tight sm:text-7xl">
                <span className="text-[#E0F354]">FRESH</span> FOOD.
                <br />
                ZERO GUESSWORK.
              </h1>

              <p className="mt-5 max-w-xl text-base font-medium text-white/90 sm:text-lg">
                Say{" "}
                <span className="rounded bg-black/20 px-1.5 py-0.5 font-mono text-sm">
                  &ldquo;order something spicy under ₹300 in 30 mins, no peanuts, I&apos;m veg&rdquo;
                </span>{" "}
                and Genie enforces every diet, allergen, budget, and confirmation rule in server code.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  onClick={user ? () => router.push("/app") : handleInstantDemo}
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-full bg-[#E0F354] px-7 py-3.5 text-sm font-black uppercase tracking-wide text-[#141414] shadow-md transition hover:bg-[#D4E83E] disabled:opacity-60"
                >
                  {busy ? "Creating Session..." : user ? "Open Genie Workspace" : "Grab Demo Session"}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-full border-2 border-white/30 bg-white/10 px-6 py-3 text-sm font-bold text-white backdrop-blur transition hover:bg-white/20"
                >
                  Custom Diet & Allergens
                </Link>
              </div>
            </div>

            {/* Right Swatch Stack inspired by Sol Citrus */}
            <div className="grid gap-3.5 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-1">
              <div className="group rounded-2xl border border-white/15 bg-[#005C47] p-5 text-white shadow-[0_14px_30px_-10px_rgba(0,0,0,0.45)] transition-all duration-200 hover:-translate-y-1 lg:-rotate-1 lg:hover:rotate-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-[#E0F354]">
                    <span className="h-2 w-2 rounded-full bg-[#E0F354]" />
                    01 · Forest Guardrails
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-[#E0F354]">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2.5 text-sm font-semibold leading-snug text-white/95">
                  Transitive allergen closure, Jain/Veg/Egg lattice &amp; closed-restaurant blocks enforced in Go.
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#E0F354]/90">
                  <span className="rounded-md bg-black/25 px-2 py-0.5 font-mono">0% Violations</span>
                  <span className="rounded-md bg-black/25 px-2 py-0.5 font-mono">Code-Enforced</span>
                </div>
              </div>

              <div className="group rounded-2xl border border-black/10 bg-[#E0F354] p-5 text-[#141414] shadow-[0_14px_30px_-10px_rgba(0,0,0,0.35)] transition-all duration-200 hover:-translate-y-1 lg:translate-x-2 lg:rotate-1 lg:hover:rotate-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-[#005C47]">
                    <span className="h-2 w-2 rounded-full bg-[#005C47]" />
                    02 · Crest MCP Engine
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#005C47]/15 text-[#005C47]">
                    <Terminal className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2.5 text-sm font-semibold leading-snug">
                  Remote Streamable HTTP{" "}
                  <code className="rounded bg-[#005C47]/15 px-1.5 py-0.5 font-mono text-xs font-bold text-[#005C47]">
                    /mcp
                  </code>{" "}
                  with HMAC-signed{" "}
                  <code className="rounded bg-[#005C47]/15 px-1.5 py-0.5 font-mono text-xs font-bold text-[#005C47]">
                    confirmation_id
                  </code>{" "}
                  &amp; &gt;₹2,000 step-up gate.
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#005C47]">
                  <span className="rounded-md bg-[#005C47]/15 px-2 py-0.5 font-mono">8 Typed Tools</span>
                  <span className="rounded-md bg-[#005C47]/15 px-2 py-0.5 font-mono">HMAC-SHA256</span>
                </div>
              </div>

              <div className="group rounded-2xl border border-black/10 bg-white p-5 text-[#141414] shadow-[0_14px_30px_-10px_rgba(0,0,0,0.3)] transition-all duration-200 hover:-translate-y-1 lg:-rotate-1 lg:hover:rotate-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-[#FD550A]">
                    <span className="h-2 w-2 rounded-full bg-[#FD550A]" />
                    03 · Hinglish + Voice
                  </span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FD550A]/10 text-[#FD550A]">
                    <Mic className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2.5 text-sm font-semibold leading-snug">
                  Speak or type in Hinglish (&ldquo;kuch teekha veg 300 ke andar&rdquo;) with live SSE order tracking.
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#FD550A]">
                  <span className="rounded-md bg-[#FD550A]/10 px-2 py-0.5 font-mono">Hands-Free Mic</span>
                  <span className="rounded-md bg-[#FD550A]/10 px-2 py-0.5 font-mono">Live SSE</span>
                </div>
              </div>
            </div>
          </div>

          {/* Checker strip bottom accent */}
          <div className="checker-strip -mx-8 -mb-8 mt-10 h-4 sm:-mx-14 sm:-mb-14" />
        </div>

        {/* Bottom 3-column metrics strip */}
        <div className="mt-10 grid gap-5 sm:grid-cols-3">
          <div className="rounded-2xl border border-black/10 bg-white p-6">
            <Zap className="h-5 w-5 text-[#FD550A]" />
            <h3 className="mt-3 text-base font-extrabold">Pareto + MMR Ranking</h3>
            <p className="mt-1 text-sm text-[#5C5B55]">
              Dishes scored on Bayesian rating, tortuosity-adjusted ETA, true-total budget (incl. 5% GST + delivery), and diversity.
            </p>
          </div>
          <div className="rounded-2xl border border-black/10 bg-white p-6">
            <ShieldCheck className="h-5 w-5 text-[#005C47]" />
            <h3 className="mt-3 text-base font-extrabold">Zero-TOCTOU Checkout</h3>
            <p className="mt-1 text-sm text-[#5C5B55]">
              Single-use, 5-minute expiring confirmation tokens bound to `user_id`, `cart_hash`, and `total_inr`.
            </p>
          </div>
          <div className="rounded-2xl border border-black/10 bg-white p-6">
            <Terminal className="h-5 w-5 text-[#FD550A]" />
            <h3 className="mt-3 text-base font-extrabold">Visible Tool Traces</h3>
            <p className="mt-1 text-sm text-[#5C5B55]">
              Inspect every live MCP call (`search_restaurants`, `get_menu`, `add_to_cart`, `preview_order`, `place_order`) inline.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
