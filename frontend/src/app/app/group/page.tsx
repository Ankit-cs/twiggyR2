"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { TwiggyNav } from "@/components/TwiggyNav";
import { useTwiggy } from "@/context/TwiggyContext";
import { GO_SERVER_URL } from "@/lib/twiggyApi";
import { Users } from "lucide-react";

export default function GroupCreatePage() {
  const router = useRouter();
  const { token, user, loading } = useTwiggy();
  const [busy, setBusy] = useState(false);

  if (loading || !user) return null;

  const createGroup = async () => {
    if (!token) return;
    setBusy(true);
    try {
      const res = await fetch(`${GO_SERVER_URL}/api/group`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json()) as { group: { code: string } };
      router.push(`/app/group/${json.group.code}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5EE] text-[#141414]">
      <TwiggyNav />
      <main className="mx-auto max-w-2xl px-4 py-12 pb-20 sm:px-6">
        <div className="rounded-3xl border border-black/10 bg-white p-8 text-center shadow-sm">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E0F354] text-[#005C47]">
            <Users className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-2xl font-black">Group Orders via Shared Link</h1>
          <p className="mt-2 text-sm text-[#5C5B55]">
            Start a group room, share the link with friends, and let everyone add dishes while your{" "}
            <strong className="text-[#005C47]">{user.diet.toUpperCase()}</strong> &amp; allergen guardrails stay enforced in Go.
          </p>
          <button
            type="button"
            onClick={createGroup}
            disabled={busy}
            className="mt-6 rounded-full bg-[#FD550A] px-7 py-3 text-xs font-black uppercase tracking-wide text-white hover:bg-[#E04704] disabled:opacity-60"
          >
            {busy ? "Creating..." : "Create Shareable Group Link"}
          </button>
        </div>
      </main>
    </div>
  );
}
