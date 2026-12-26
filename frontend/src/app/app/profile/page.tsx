"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { TwiggyNav } from "@/components/TwiggyNav";
import { useTwiggy } from "@/context/TwiggyContext";
import { twiggyApi } from "@/lib/twiggyApi";
import { DietType, RecommendedDish } from "@/types/twiggy";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];

export default function ProfilePage() {
  const router = useRouter();
  const { token, user, orders, loading, refreshProfile, refreshCart } = useTwiggy();

  const [city, setCity] = useState("Bengaluru");
  const [address, setAddress] = useState("");
  const [diet, setDiet] = useState<DietType>("veg");
  const [allergensText, setAllergensText] = useState("");
  const [budget, setBudget] = useState(500);
  const [usual, setUsual] = useState<RecommendedDish[]>([]);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  useEffect(() => {
    if (user) {
      setCity(user.city);
      setAddress(user.address);
      setDiet(user.diet);
      setAllergensText(user.allergens.join(", "));
      setBudget(user.budget);
    }
  }, [user]);

  useEffect(() => {
    if (token) {
      twiggyApi
        .usualDishes(token)
        .then((res) => setUsual(res.usual || []))
        .catch(() => {});
    }
  }, [token]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSavedMsg(null);
    await twiggyApi.updateMe(token, {
      city,
      address,
      diet,
      allergens: allergensText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      budget: Number(budget) || 500,
    });
    await refreshProfile();
    setSavedMsg("Profile guardrails updated!");
  };

  if (loading || !user) return null;

  return (
    <div className="min-h-screen bg-[#F7F5EE] text-[#141414]">
      <TwiggyNav />
      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-12">
        <section className="rounded-3xl border border-black/10 bg-white p-6 shadow-sm lg:col-span-5">
          <h1 className="text-xl font-black">Guardrail Profile</h1>
          <p className="mt-1 text-xs text-[#5C5B55]">
            Enforced at `/mcp` and REST endpoints for {user.email}.
          </p>

          {savedMsg && (
            <div className="mt-4 rounded-xl bg-[#E0F354] px-3 py-2 text-xs font-bold">
              {savedMsg}
            </div>
          )}

          <form onSubmit={handleSave} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase text-[#5C5B55]">City</label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 w-full rounded-xl border border-black/15 bg-[#F7F5EE]/60 px-3 py-2 text-sm"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-[#5C5B55]">Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 w-full rounded-xl border border-black/15 bg-[#F7F5EE]/60 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-[#5C5B55]">Diet</label>
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value as DietType)}
                className="mt-1 w-full rounded-xl border border-black/15 bg-[#F7F5EE]/60 px-3 py-2 text-sm"
              >
                <option value="veg">Vegetarian</option>
                <option value="jain">Jain</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="nonveg">Non-Veg</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-[#5C5B55]">
                Allergens (comma-separated)
              </label>
              <input
                type="text"
                value={allergensText}
                onChange={(e) => setAllergensText(e.target.value)}
                className="mt-1 w-full rounded-xl border border-black/15 bg-[#F7F5EE]/60 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-[#5C5B55]">
                Default Budget (₹)
              </label>
              <input
                type="number"
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-black/15 bg-[#F7F5EE]/60 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-full bg-[#005C47] py-2.5 text-xs font-black uppercase text-white hover:bg-[#004535]"
            >
              Save Profile
            </button>
          </form>
        </section>

        <section className="space-y-6 lg:col-span-7">
          {/* G2: Your Usual */}
          <div className="rounded-3xl border border-black/10 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-black">Your Usual (Preference Memory)</h2>
            {usual.length === 0 ? (
              <p className="mt-2 text-xs text-[#5C5B55]">
                Place an order to build your decayed preference memory.
              </p>
            ) : (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {usual.map((d) => (
                  <div key={d.id} className="flex items-center justify-between rounded-2xl bg-[#F7F5EE] p-3">
                    <div>
                      <p className="text-sm font-bold">{d.name}</p>
                      <p className="text-xs text-[#5C5B55]">
                        {d.restaurant_name} · ₹{d.price}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!token) return;
                        await twiggyApi.addToCart(token, d.id, 1, true);
                        await refreshCart();
                        router.push("/app");
                      }}
                      className="rounded-full bg-[#FD550A] px-3 py-1 text-xs font-bold text-white"
                    >
                      Reorder
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Order History */}
          <div className="rounded-3xl border border-black/10 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-black">Order History ({orders.length})</h2>
            <div className="mt-4 space-y-3">
              {orders.map((o) => (
                <Link
                  key={o.id}
                  href={`/app/orders/${o.id}`}
                  className="block rounded-2xl border border-black/10 p-4 transition hover:border-[#005C47]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold">{o.id}</span>
                    <span className="rounded-full bg-[#E0F354] px-2.5 py-0.5 text-[11px] font-black">
                      {o.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-bold">{o.restaurant_name}</p>
                  <p className="text-xs text-[#5C5B55]">
                    {o.items.map((i) => `${i.name} ×${i.quantity}`).join(", ")} · Total ₹{o.total_inr}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
