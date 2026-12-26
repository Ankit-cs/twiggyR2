"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { TwiggyNav } from "@/components/TwiggyNav";
import { DietBadge } from "@/components/ConstraintProof";
import { useTwiggy } from "@/context/TwiggyContext";
import { twiggyApi } from "@/lib/twiggyApi";
import { RecommendedDish, RestaurantSummary } from "@/types/twiggy";
import { ShieldAlert, ShieldCheck, Star } from "lucide-react";

export default function RestaurantDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { token, user, loading, refreshCart } = useTwiggy();

  const [restaurant, setRestaurant] = useState<RestaurantSummary | null>(null);
  const [dishes, setDishes] = useState<RecommendedDish[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!token || !params.id) return;
    twiggyApi
      .getMenu(token, params.id)
      .then((res) => {
        setRestaurant(res.restaurant);
        setDishes(res.dishes || []);
      })
      .catch(() => {});
  }, [token, params.id]);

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
        setToast(`Blocked: ${msg}`);
      }
    }
  };

  if (loading || !user) return null;

  return (
    <div className="min-h-screen bg-[#F7F5EE] text-[#141414]">
      <TwiggyNav />
      <main className="mx-auto max-w-4xl px-4 py-8 pb-20 sm:px-6">
        <Link href="/app/explore" className="text-xs font-bold text-[#005C47]">
          ← Back to Explore
        </Link>

        {!restaurant ? (
          <div className="mt-4 rounded-3xl bg-white p-8 text-center text-sm font-bold">
            Loading restaurant {params.id}...
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            <div className="rounded-3xl bg-[#005C47] p-6 text-white">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="font-mono text-xs font-bold text-[#E0F354]">
                    {restaurant.id} · {restaurant.city}
                  </span>
                  <h1 className="mt-1 text-2xl font-black">{restaurant.name}</h1>
                  <p className="mt-1 text-xs text-white/80">
                    {restaurant.cuisine} · {restaurant.open_hours} ·{" "}
                    {restaurant.is_open ? "OPEN" : "CLOSED"}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E0F354] px-3 py-1 text-xs font-black text-[#141414]">
                  <Star className="h-3.5 w-3.5 fill-current" />
                  {restaurant.rating}
                </span>
              </div>
              <p className="mt-3 rounded-xl bg-black/20 p-2.5 font-mono text-[11px] text-white/80">
                {restaurant.description}
              </p>
            </div>

            {toast && (
              <div className="flex items-center justify-between rounded-2xl bg-[#E0F354] px-4 py-2.5 text-xs font-bold">
                <span>{toast}</span>
                <button
                  type="button"
                  onClick={() => router.push("/app")}
                  className="underline"
                >
                  Open Cart in Genie →
                </button>
              </div>
            )}

            <div className="divide-y divide-black/10 rounded-3xl border border-black/10 bg-white px-6">
              {dishes.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-4 py-4">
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
                    <p className="mt-1 text-xs text-[#5C5B55]">
                      ₹{d.price} (Est. total ₹{d.estimated_total_inr}) · Spice {d.spice_level}/5 · ETA{" "}
                      {d.eta_minutes}m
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
                    className="shrink-0 rounded-full bg-[#FD550A] px-4 py-2 text-xs font-black uppercase text-white hover:bg-[#E04704]"
                  >
                    Add
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
