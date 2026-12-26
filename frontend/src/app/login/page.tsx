"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTwiggy } from "@/context/TwiggyContext";
import { twiggyApi } from "@/lib/twiggyApi";
import { DietType } from "@/types/twiggy";
import { Sparkles } from "lucide-react";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS: Array<{ value: DietType; label: string }> = [
  { value: "veg", label: "Vegetarian" },
  { value: "jain", label: "Jain (No Onion/Garlic)" },
  { value: "eggetarian", label: "Eggetarian" },
  { value: "nonveg", label: "Non-Veg" },
];

export default function LoginPage() {
  const router = useRouter();
  const { setSession, createQuickEvalSession } = useTwiggy();

  const [mode, setMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("Indiranagar 100ft Rd");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState<DietType>("veg");
  const [allergensText, setAllergensText] = useState("peanuts");
  const [budget, setBudget] = useState(500);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "login") {
        const res = await twiggyApi.login({ email, password });
        setSession(res.token, res.user);
      } else {
        const allergens = allergensText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const res = await twiggyApi.register({
          email,
          password,
          name: name || "Twiggy Diner",
          address,
          city,
          diet,
          allergens,
          budget: Number(budget) || 500,
        });
        setSession(res.token, res.user);
      }
      router.push("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  const handleQuickEval = async () => {
    setError(null);
    setBusy(true);
    try {
      const allergens = allergensText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      await createQuickEvalSession({
        diet,
        allergens,
        city,
        budget: Number(budget) || 500,
      });
      router.push("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create eval session");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5EE] px-4 py-10 text-[#141414] citrus-grid-bg">
      <div className="mx-auto max-w-lg">
        <Link href="/" className="mb-6 inline-flex items-center gap-2 text-sm font-bold text-[#005C47]">
          ← Back to Twiggy Genie
        </Link>

        <div className="overflow-hidden rounded-3xl border border-black/10 bg-white shadow-xl">
          <div className="bg-[#005C47] px-7 py-6 text-white">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-black tracking-tight">
                {mode === "register" ? "Create Your Food Profile" : "Welcome Back"}
              </h1>
              <span className="rounded-full bg-[#E0F354] px-3 py-1 text-xs font-black text-[#141414]">
                M1 AUTH
              </span>
            </div>
            <p className="mt-1 text-sm text-white/80">
              Your diet, allergens, city, and budget are enforced in server code on every order.
            </p>
          </div>

          <div className="p-7">
            <div className="mb-5 flex rounded-full bg-[#F7F5EE] p-1">
              <button
                type="button"
                onClick={() => setMode("register")}
                className={`flex-1 rounded-full py-2 text-xs font-bold transition ${
                  mode === "register" ? "bg-[#FD550A] text-white" : "text-[#5C5B55]"
                }`}
              >
                Sign Up
              </button>
              <button
                type="button"
                onClick={() => setMode("login")}
                className={`flex-1 rounded-full py-2 text-xs font-bold transition ${
                  mode === "login" ? "bg-[#FD550A] text-white" : "text-[#5C5B55]"
                }`}
              >
                Sign In
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#5C5B55]">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1 w-full rounded-xl border border-black/15 bg-[#F7F5EE]/60 px-3.5 py-2.5 text-sm outline-none focus:border-[#FD550A]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#5C5B55]">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="mt-1 w-full rounded-xl border border-black/15 bg-[#F7F5EE]/60 px-3.5 py-2.5 text-sm outline-none focus:border-[#FD550A]"
                />
              </div>

              {mode === "register" && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#5C5B55]">
                        Name
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ankit"
                        className="mt-1 w-full rounded-xl border border-black/15 bg-[#F7F5EE]/60 px-3.5 py-2.5 text-sm outline-none focus:border-[#FD550A]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#5C5B55]">
                        City
                      </label>
                      <select
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-black/15 bg-[#F7F5EE]/60 px-3.5 py-2.5 text-sm outline-none focus:border-[#FD550A]"
                      >
                        {CITIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#5C5B55]">
                      Delivery Address
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-black/15 bg-[#F7F5EE]/60 px-3.5 py-2.5 text-sm outline-none focus:border-[#FD550A]"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#5C5B55]">
                        Diet
                      </label>
                      <select
                        value={diet}
                        onChange={(e) => setDiet(e.target.value as DietType)}
                        className="mt-1 w-full rounded-xl border border-black/15 bg-[#F7F5EE]/60 px-3.5 py-2.5 text-sm outline-none focus:border-[#FD550A]"
                      >
                        {DIETS.map((d) => (
                          <option key={d.value} value={d.value}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#5C5B55]">
                        Default Budget (₹)
                      </label>
                      <input
                        type="number"
                        min={100}
                        value={budget}
                        onChange={(e) => setBudget(Number(e.target.value))}
                        className="mt-1 w-full rounded-xl border border-black/15 bg-[#F7F5EE]/60 px-3.5 py-2.5 text-sm outline-none focus:border-[#FD550A]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#5C5B55]">
                      Allergens (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={allergensText}
                      onChange={(e) => setAllergensText(e.target.value)}
                      placeholder="peanuts, tree_nut, dairy"
                      className="mt-1 w-full rounded-xl border border-black/15 bg-[#F7F5EE]/60 px-3.5 py-2.5 text-sm outline-none focus:border-[#FD550A]"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-full bg-[#FD550A] py-3 text-sm font-black uppercase tracking-wide text-white shadow-sm transition hover:bg-[#E04704] disabled:opacity-60"
              >
                {busy ? "Please wait..." : mode === "register" ? "Create Account & Enter Genie" : "Sign In"}
              </button>
            </form>

            <div className="mt-5 border-t border-black/10 pt-5">
              <button
                type="button"
                onClick={handleQuickEval}
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#E0F354] py-2.5 text-xs font-black uppercase tracking-wide text-[#141414] transition hover:bg-[#D4E83E] disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4 text-[#005C47]" />
                Instant Demo Session (POST /api/eval/token)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
