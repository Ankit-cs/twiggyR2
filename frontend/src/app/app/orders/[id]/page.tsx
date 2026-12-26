"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { TwiggyNav } from "@/components/TwiggyNav";
import { useTwiggy } from "@/context/TwiggyContext";
import { GO_SERVER_URL, twiggyApi } from "@/lib/twiggyApi";
import { Order, OrderStatus } from "@/types/twiggy";
import { CheckCircle2, XCircle } from "lucide-react";

const ORDER_STEPS: OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const { token, user, loading } = useTwiggy();
  const [order, setOrder] = useState<Order | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!token || !params.id) return;
    const controller = new AbortController();

    (async () => {
      try {
        const res = await fetch(`${GO_SERVER_URL}/api/orders/${params.id}/stream`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!res.body) return;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const parsed = JSON.parse(line.slice(6)) as { order: Order };
              if (parsed.order) setOrder(parsed.order);
            }
          }
        }
      } catch {
        // stream ended
      }
    })();

    return () => controller.abort();
  }, [token, params.id]);

  const handleCancel = async () => {
    if (!token || !order) return;
    setMsg(null);
    try {
      const res = await twiggyApi.cancelOrder(token, order.id, "Cancelled from order receipt");
      setOrder(res.order);
      setMsg("Order cancelled.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Could not cancel order");
    }
  };

  if (loading || !user) return null;

  return (
    <div className="min-h-screen bg-[#F7F5EE] text-[#141414]">
      <TwiggyNav />
      <main className="mx-auto max-w-2xl px-4 py-8 pb-20 sm:px-6">
        <Link href="/app/profile" className="text-xs font-bold text-[#005C47]">
          ← Back to Orders
        </Link>

        {!order ? (
          <div className="mt-4 rounded-3xl bg-white p-8 text-center text-sm font-bold">
            Loading order {params.id}...
          </div>
        ) : (
          <div className="mt-4 overflow-hidden rounded-3xl border border-black/10 bg-white shadow-sm">
            <div className="bg-[#005C47] p-6 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-[#E0F354]">
                    Live SSE Receipt
                  </span>
                  <h1 className="font-mono text-xl font-black">{order.id}</h1>
                  <p className="text-xs text-white/80">
                    {order.restaurant_name} · ETA {order.eta_minutes} mins
                  </p>
                </div>
                <span className="rounded-full bg-[#E0F354] px-3 py-1 text-xs font-black text-[#141414]">
                  {order.status}
                </span>
              </div>

              <div className="mt-5 space-y-2">
                {ORDER_STEPS.map((step) => {
                  const idx = ORDER_STEPS.indexOf(step);
                  const curr = ORDER_STEPS.indexOf(order.status);
                  const done = order.status !== "CANCELLED" && curr >= idx;
                  return (
                    <div key={step} className="flex items-center gap-2 text-xs">
                      <CheckCircle2 className={`h-4 w-4 ${done ? "text-[#E0F354]" : "text-white/25"}`} />
                      <span className={done ? "font-bold" : "text-white/45"}>
                        {step.replace(/_/g, " ")}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-6">
              {msg && (
                <div className="mb-4 rounded-xl bg-[#E0F354] px-3 py-2 text-xs font-bold">
                  {msg}
                </div>
              )}

              <h2 className="text-xs font-black uppercase tracking-wider text-[#5C5B55]">
                Items
              </h2>
              <div className="mt-2 divide-y divide-black/10">
                {order.items.map((it, i) => (
                  <div key={`${it.dish_id}-${i}`} className="flex justify-between py-2.5 text-sm">
                    <span>
                      <strong>{it.name}</strong> × {it.quantity}
                    </span>
                    <span className="font-bold">₹{it.price * it.quantity}</span>
                  </div>
                ))}
              </div>

              <div className="mt-4 space-y-1 border-t border-black/10 pt-3 text-xs">
                <div className="flex justify-between text-[#5C5B55]">
                  <span>Subtotal</span>
                  <span>₹{order.subtotal_inr}</span>
                </div>
                <div className="flex justify-between text-[#5C5B55]">
                  <span>GST (5%)</span>
                  <span>₹{order.tax_inr}</span>
                </div>
                <div className="flex justify-between text-[#5C5B55]">
                  <span>Delivery Fee</span>
                  <span>₹{order.delivery_fee_inr}</span>
                </div>
                <div className="flex justify-between pt-1 text-base font-black">
                  <span>Total</span>
                  <span>₹{order.total_inr}</span>
                </div>
              </div>

              {(order.status === "PLACED" || order.status === "ACCEPTED") && (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="mt-5 flex w-full items-center justify-center gap-1.5 rounded-full border border-red-300 bg-red-50 py-2.5 text-xs font-black uppercase text-red-700 hover:bg-red-100"
                >
                  <XCircle className="h-4 w-4" />
                  Cancel Order
                </button>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
