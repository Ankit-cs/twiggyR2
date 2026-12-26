"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { TwiggyNav } from "@/components/TwiggyNav";
import { DietBadge } from "@/components/ConstraintProof";
import { getCuisineBanner } from "@/lib/cuisineMedia";
import { useTwiggy } from "@/context/TwiggyContext";
import { twiggyApi } from "@/lib/twiggyApi";
import { RecommendedDish, RestaurantSummary } from "@/types/twiggy";
import { Plus, ShieldAlert, ShieldCheck, Sparkles, Star } from "lucide-react";

export default function ExplorePage() {
  const router = useRouter();
  const { token, user, loading, refreshCart } = useTwiggy();

  const [recs, setRecs] = useState<RecommendedDish[]>([]);
  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [selectedRest, setSelectedRest] = useState<RestaurantSummary | null>(null);
  const [menuDishes, setMenuDishes] = useState<RecommendedDish[]>([]);
  const [query, setQuery] = useState("");
  const [maxPrice, setMaxPrice] = useState<string>("");
  const [weather, setWeather] = useState<{ city: string; temp_c: number; condition: string; hint: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  const loadExplore = async () => {
    if (!token) return;
    const [recRes, restRes] = await Promise.all([
      twiggyApi.recommendDishes(token, {
        q: query || undefined,
        max_price: maxPrice ? Number(maxPrice) : undefined,
        limit: 6,
      }),
      twiggyApi.searchRestaurants(token, {
        q: query || undefined,
        max_price: maxPrice ? Number(maxPrice) : undefined,
        limit: 12,
      }),
    ]);
    setRecs(recRes.recommendations || []);
    if (recRes.weather) setWeather(recRes.weather);
    setRestaurants(restRes.restaurants || []);
  };

  useEffect(() => {
    if (token) loadExplore();
  }, [token]);

  const openMenu = async (r: RestaurantSummary) => {
    if (!token) return;
    setSelectedRest(r);
    const res = await twiggyApi.getMenu(token, r.id);
    setMenuDishes(res.dishes || []);
  };

  const handleAdd = async (dishId: string) => {
    if (!token) return;
    setToast(null);
    try {
      await twiggyApi.addToCart(token, dishId, 1, false);
      await refreshCart();
      setToast("Added to cart!");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Blocked";
      if (msg.includes("Clear cart or set replace_cart")) {
        await twiggyApi.addToCart(token, dishId, 1, true);
        await refreshCart();
        setToast("Replaced cart and added dish!");
      } else {
        setToast(`Blocked by Guardrail: ${msg}`);
      }
    }
  };

  if (loading || !user) return null;

  return (
    <div className="min-h-screen bg-[#F7F5EE] text-[#141414]">
      <TwiggyNav />
      <main className="mx-auto max-w-7xl px-4 py-8 pb-20 sm:px-6 md:pb-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E0F354] px-3 py-1 text-xs font-black text-[#141414]">
              <Sparkles className="h-3.5 w-3.5 text-[#005C47]" />
              PARETO + MMR RECOMMENDATIONS
            </span>
            <h1 className="mt-2 text-3xl font-black tracking-tight">
              Safe Picks in {user.city}
            </h1>
            {weather && (
              <p className="mt-1 text-xs font-semibold text-[#005C47]">
                Live Weather: {weather.temp_c}°C ({weather.condition}) · {weather.hint}
              </p>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadExplore();
            }}
            className="flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search dish, cuisine, or Hinglish..."
              className="rounded-full border border-black/15 bg-white px-4 py-2 text-sm outline-none focus:border-[#FD550A]"
            />
            <input
              type="number"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="Max ₹"
              className="w-24 rounded-full border border-black/15 bg-white px-3 py-2 text-sm outline-none focus:border-[#FD550A]"
            />
            <button
              type="submit"
              className="rounded-full bg-[#FD550A] px-5 py-2 text-xs font-black uppercase text-white hover:bg-[#E04704]"
            >
              Filter
            </button>
          </form>
        </div>

        {toast && (
          <div className="mt-4 rounded-2xl border border-[#005C47]/25 bg-[#E0F354] px-4 py-2.5 text-xs font-bold">
            {toast}
          </div>
        )}

        {/* Pareto Top Dishes */}
        <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {recs.map((d) => {
            const banner = getCuisineBanner(d.cuisine);
            return (
              <div
                key={d.id}
                className="flex flex-col justify-between overflow-hidden rounded-2xl border border-black/10 bg-white shadow-sm"
              >
                <div>
                  <div className={`flex items-center justify-between px-4 py-2 ${banner.bgClass}`}>
                    <span className={`text-[11px] font-black uppercase tracking-wider ${banner.accentClass}`}>
                      {banner.emoji} {banner.label}
                    </span>
                    <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-black text-[#141414]">
                      ₹{d.price}
                    </span>
                  </div>
                  <div className="p-5 pb-0">
                    <DietBadge vegType={d.veg_type} jainFriendly={d.jain_friendly} />
                    <h3 className="mt-1.5 text-base font-extrabold">{d.name}</h3>
                    <p className="mt-1 text-xs font-semibold text-[#5C5B55]">
                      {d.restaurant_name} · {d.cuisine}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-bold">
                      <span className="rounded-full bg-[#F7F5EE] px-2.5 py-0.5">
                        Est. Total ₹{d.estimated_total_inr}
                      </span>
                      <span className="rounded-full bg-[#F7F5EE] px-2.5 py-0.5">
                        ETA {d.eta_minutes}m
                      </span>
                      <span className="rounded-full bg-[#E0F354] px-2.5 py-0.5">
                        ★ {d.bayesian_rating}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="p-5 pt-4">
                  <button
                    type="button"
                    onClick={() => handleAdd(d.id)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FD550A] py-2 text-xs font-black uppercase text-white hover:bg-[#E04704]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add to Cart
                  </button>
                </div>
              </div>
            );
          })}
        </section>

        {/* Restaurants + Selected Menu */}
        <section className="mt-10 grid gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <h2 className="text-lg font-black">Restaurants ({restaurants.length})</h2>
            {restaurants.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => openMenu(r)}
                className={`w-full rounded-2xl border p-4 text-left transition ${
                  selectedRest?.id === r.id
                    ? "border-[#FD550A] bg-[#FD550A]/5"
                    : "border-black/10 bg-white hover:border-[#005C47]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold">{r.name}</span>
                  <span className="flex items-center gap-1 text-xs font-bold text-[#005C47]">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    {r.rating}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#5C5B55]">
                  {r.cuisine} · {r.eta_minutes} mins · {r.matching_dishes_count} safe dishes
                </p>
              </button>
            ))}
          </div>

          <div className="lg:col-span-7">
            {!selectedRest ? (
              <div className="rounded-3xl border border-dashed border-black/20 bg-white/60 p-10 text-center text-sm font-semibold text-[#5C5B55]">
                Select a restaurant to inspect its menu and guardrail safety annotations.
              </div>
            ) : (
              <div className="rounded-3xl border border-black/10 bg-white p-6">
                <h2 className="text-xl font-black">{selectedRest.name}</h2>
                <p className="mt-1 font-mono text-[11px] text-[#5C5B55]">
                  {selectedRest.description}
                </p>
                <div className="mt-4 divide-y divide-black/10">
                  {menuDishes.map((d) => (
                    <div key={d.id} className="flex items-center justify-between gap-4 py-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <DietBadge vegType={d.veg_type} jainFriendly={d.jain_friendly} />
                          <span className="font-bold">{d.name}</span>
                          {d.safe_for_user ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#005C47]/10 px-2 py-0.5 text-[10px] font-bold text-[#005C47]">
                              <ShieldCheck className="h-3 w-3" /> Safe
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                              <ShieldAlert className="h-3 w-3" /> Blocked
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#5C5B55]">
                          ₹{d.price} · Spice {d.spice_level}/5
                        </p>
                        {d.restriction_reason && (
                          <p className="mt-0.5 text-[11px] font-semibold text-red-600">
                            {d.restriction_reason}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAdd(d.id)}
                        className="shrink-0 rounded-full bg-[#FD550A] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#E04704]"
                      >
                        Add
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
