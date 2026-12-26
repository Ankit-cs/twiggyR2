"use client";

import { AlertTriangle, CheckCircle2, ShieldCheck, XCircle } from "lucide-react";

export type ProofStatus = "pass" | "warn" | "fail";

export interface ProofRow {
  label: string;
  detail: string;
  status: ProofStatus;
}

export function ConstraintProof({
  title = "Why Genie Picked This",
  rows,
}: {
  title?: string;
  rows: ProofRow[];
}) {
  const hasFail = rows.some((r) => r.status === "fail");
  const hasWarn = rows.some((r) => r.status === "warn");
  const summaryLabel = hasFail ? "Blocked" : hasWarn ? "Needs review" : "Verified";
  const summaryCls = hasFail
    ? "bg-red-100 text-red-700"
    : hasWarn
      ? "bg-amber-100 text-amber-800"
      : "bg-[#005C47] text-[#E0F354]";

  return (
    <section
      aria-label={title}
      className="rounded-xl border border-black/10 bg-[#E0F354]/45 p-3 text-[11px]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-black uppercase tracking-wider text-[#005C47]">
          <ShieldCheck className="h-3.5 w-3.5" />
          {title}
        </span>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${summaryCls}`}>
          {summaryLabel}
        </span>
      </div>

      <ul className="mt-2 space-y-1">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 font-semibold text-[#141414]/80">
              {row.status === "pass" ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-[#005C47]" />
              ) : row.status === "warn" ? (
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
              ) : (
                <XCircle className="h-3.5 w-3.5 text-red-600" />
              )}
              {row.label}
            </span>
            <span className="font-bold text-[#141414]">{row.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DietBadge({
  vegType,
  jainFriendly,
}: {
  vegType: string;
  jainFriendly?: boolean;
}) {
  const isVeg = vegType === "veg";
  const isEgg = vegType === "egg";

  const borderColor = isVeg
    ? "border-[#005C47]"
    : isEgg
      ? "border-amber-600"
      : "border-red-600";
  const dotColor = isVeg
    ? "bg-[#005C47]"
    : isEgg
      ? "bg-amber-600"
      : "bg-red-600";
  const label = jainFriendly
    ? "Jain"
    : isVeg
      ? "Veg"
      : isEgg
        ? "Egg"
        : "Non-Veg";

  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#141414]">
      <span
        aria-hidden="true"
        className={`flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border-[1.5px] ${borderColor}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
      </span>
      {label}
    </span>
  );
}
