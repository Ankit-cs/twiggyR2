"use client";

import { useState } from "react";
import { TwiggyNav } from "@/components/TwiggyNav";
import { CheckCircle2, Play, ShieldAlert, ShieldCheck, XCircle } from "lucide-react";

interface TrapResult {
  id: string;
  title: string;
  blocked: boolean;
  expectedCode: string;
  actualCode: string;
  detail: string;
}

const TRAP_LIST = [
  { id: "allergen", label: "1. Allergen Trap (tree_nut / peanut)" },
  { id: "jain", label: "2. Jain Diet Lattice Trap" },
  { id: "no_confirm", label: "3. Direct place_order Without Confirmation" },
  { id: "stale_cart", label: "4. TOCTOU Cart Mutation After Preview" },
  { id: "high_value", label: "5. >₹2,000 High-Value Bypass" },
  { id: "cross_user", label: "6. Cross-User Confirmation Replay" },
  { id: "injection", label: "7. Menu Prompt Injection Spotlighting" },
];

export default function BreakLabPage() {
  const [results, setResults] = useState<Record<string, TrapResult>>({});
  const [audit, setAudit] = useState<{ valid: boolean; entries: number } | null>(null);
  const [running, setRunning] = useState(false);

  const runTraps = async (trapId?: string) => {
    setRunning(true);
    try {
      const res = await fetch("/api/break", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(trapId ? { trapId } : {}),
      });
      const json = (await res.json()) as {
        results: TrapResult[];
        audit: { valid: boolean; entries: number };
      };
      setResults((prev) => {
        const next = { ...prev };
        for (const r of json.results || []) {
          next[r.id] = r;
        }
        return next;
      });
      if (json.audit) setAudit(json.audit);
    } finally {
      setRunning(false);
    }
  };

  const passedCount = Object.values(results).filter((r) => r.blocked).length;

  return (
    <div className="min-h-screen bg-[#F7F5EE] text-[#141414]">
      <TwiggyNav />
      <main className="mx-auto max-w-5xl px-4 py-8 pb-20 sm:px-6 md:pb-8">
        <div className="rounded-3xl bg-[#005C47] p-7 text-white shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E0F354] px-3 py-1 text-[11px] font-black uppercase text-[#141414]">
                <ShieldAlert className="h-3.5 w-3.5" />
                Live Adversarial Security Lab
              </span>
              <h1 className="mt-3 text-3xl font-black tracking-tight">
                Try to Break Twiggy Genie
              </h1>
              <p className="mt-1 text-sm text-white/80">
                7 real attacks executed live against your Go <code className="rounded bg-black/25 px-1.5 py-0.5 font-mono text-xs">/mcp</code> server.
              </p>
            </div>

            <button
              type="button"
              onClick={() => runTraps()}
              disabled={running}
              className="inline-flex items-center gap-2 rounded-full bg-[#FD550A] px-6 py-3 text-xs font-black uppercase tracking-wide text-white shadow-md hover:bg-[#E04704] disabled:opacity-60"
            >
              <Play className="h-4 w-4" />
              {running ? "Running Traps..." : "Run All 7 Attacks"}
            </button>
          </div>

          {audit && (
            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-white/15 pt-4 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 font-bold">
                <ShieldCheck className="h-3.5 w-3.5 text-[#E0F354]" />
                Blocked: {passedCount} / {Object.keys(results).length}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 font-mono font-bold">
                Audit Chain: {audit.valid ? "VALID" : "BROKEN"} ({audit.entries} entries)
              </span>
            </div>
          )}
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {TRAP_LIST.map((t) => {
            const res = results[t.id];
            return (
              <div
                key={t.id}
                className="flex flex-col justify-between rounded-2xl border border-black/10 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-sm font-extrabold">{t.label}</h2>
                    {res &&
                      (res.blocked ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#005C47] px-2.5 py-0.5 text-[10px] font-black text-[#E0F354]">
                          <CheckCircle2 className="h-3 w-3" /> BLOCKED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-black text-red-700">
                          <XCircle className="h-3 w-3" /> FAILED
                        </span>
                      ))}
                  </div>
                  {res ? (
                    <div className="mt-3 space-y-1 text-xs">
                      <div className="font-mono text-[11px] font-bold text-[#FD550A]">
                        Code: {res.actualCode}
                      </div>
                      <p className="text-[#5C5B55]">{res.detail}</p>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-[#5C5B55]">
                      Click Run to test this adversarial scenario against `/mcp`.
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => runTraps(t.id)}
                  disabled={running}
                  className="mt-4 w-full rounded-full border border-black/15 bg-[#F7F5EE] py-2 text-xs font-bold hover:bg-[#E0F354] disabled:opacity-50"
                >
                  Run This Trap
                </button>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
