"use client";

import { useEffect, useState } from "react";
import { Cpu } from "lucide-react";

interface ProcessingOverlayProps {
  visible: boolean;
  label?: string;
}

const STEPS = [
  "Scanning request & vague terms",
  "Verifying verbatim source quotes",
  "Locking gaps & ranking Top-5 questions",
];

export function ProcessingOverlay({
  visible,
  label = "3-Layer Audit in Progress",
}: ProcessingOverlayProps) {
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    if (!visible) {
      setActiveStep(0);
      return;
    }
    setActiveStep(0);
    const t1 = setTimeout(() => setActiveStep(1), 220);
    const t2 = setTimeout(() => setActiveStep(2), 450);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-sm rounded-2xl border border-[#D8CBB3]/18 bg-[#161614] p-6 space-y-5 shadow-2xl">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#D8CBB3]/16 bg-[#1E1E1C]">
            <Cpu className="h-5 w-5 text-[#2F6BFF] animate-pulse" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#EFE7D8]">On-Device Processing</h3>
            <p className="text-xs text-[#9C9281]">{label}</p>
          </div>
        </div>

        <div className="space-y-3">
          {STEPS.map((stepText, idx) => {
            const done = idx < activeStep;
            const current = idx === activeStep;
            return (
              <div key={stepText} className="space-y-1.5">
                <div className="flex items-center gap-2.5 text-xs">
                  <span
                    className={`h-2 w-2 rounded-full transition-colors ${
                      done
                        ? "bg-[#22C55E]"
                        : current
                          ? "bg-[#2F6BFF] animate-ping"
                          : "bg-[#9C9281]/40"
                    }`}
                  />
                  <span
                    className={
                      done
                        ? "text-[#86EFAC]"
                        : current
                          ? "text-[#EFE7D8] font-medium"
                          : "text-[#9C9281]"
                    }
                  >
                    {stepText}
                  </span>
                </div>
                {current && (
                  <div className="ml-4 h-1 w-4/5 overflow-hidden rounded-full bg-[#1E1E1C]">
                    <div className="h-full w-2/3 rounded-full bg-[#2F6BFF] animate-pulse" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="border-t border-[#D8CBB3]/12 pt-3 font-mono text-[10px] text-[#9C9281]">
          100% On-Device · Zero Cloud Keys
        </div>
      </div>
    </div>
  );
}
