"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { TwiggyNav } from "@/components/TwiggyNav";
import { useTwiggy } from "@/context/TwiggyContext";
import { Receipt, RefreshCw } from "lucide-react";

export default function OrdersListPage() {
  const router = useRouter();
  const { user, orders, loading, refreshOrders } = useTwiggy();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) return null;

  return (
    <div className="min-h-screen bg-[#F7F5EE] text-[#141414]">
      <TwiggyNav />
      <main className="mx-auto max-w-4xl px-4 py-8 pb-20 sm:px-6 md:pb-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E0F354] px-3 py-1 text-xs font-black text-[#141414]">
              <Receipt className="h-3.5 w-3.5 text-[#005C47]" />
              LIVE ORDER TRACKING
            </span>
            <h1 className="mt-2 text-3xl font-black tracking-tight">
              Your Orders ({orders.length})
            </h1>
          </div>

          <button
            type="button"
            onClick={() => refreshOrders()}
            className="inline-flex items-center gap-1.5 rounded-full border border-black/15 bg-white px-4 py-2 text-xs font-bold hover:bg-[#E0F354]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        {orders.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-dashed border-black/20 bg-white p-10 text-center">
            <p className="text-sm font-bold text-[#5C5B55]">No orders placed yet.</p>
            <Link
              href="/app"
              className="mt-4 inline-block rounded-full bg-[#FD550A] px-6 py-2.5 text-xs font-black uppercase text-white"
            >
              Order with Genie →
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {orders.map((o) => (
              <Link
                key={o.id}
                href={`/app/orders/${o.id}`}
                className="block rounded-2xl border border-black/10 bg-white p-5 shadow-sm transition hover:border-[#005C47]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-bold text-[#005C47]">{o.id}</span>
                    <h2 className="text-base font-extrabold">{o.restaurant_name}</h2>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-black ${
                      o.status === "CANCELLED"
                        ? "bg-red-100 text-red-700"
                        : o.status === "DELIVERED"
                          ? "bg-[#005C47] text-white"
                          : "bg-[#E0F354] text-[#141414]"
                    }`}
                  >
                    {o.status}
                  </span>
                </div>
                <p className="mt-2 text-xs text-[#5C5B55]">
                  {o.items.map((i) => `${i.name} ×${i.quantity}`).join(", ")}
                </p>
                <div className="mt-3 flex items-center justify-between border-t border-black/10 pt-2.5 text-xs font-bold">
                  <span>Total: ₹{o.total_inr}</span>
                  <span className="text-[#FD550A]">View Live Receipt →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
