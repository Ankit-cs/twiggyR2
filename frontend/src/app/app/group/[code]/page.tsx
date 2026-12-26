"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { TwiggyNav } from "@/components/TwiggyNav";
import { useTwiggy } from "@/context/TwiggyContext";
import { GO_SERVER_URL } from "@/lib/twiggyApi";
import { Copy, Plus, ShoppingBag } from "lucide-react";

interface GroupData {
  code: string;
  host_user_id: string;
  host_name: string;
  restaurant_id?: string;
  restaurant_name?: string;
  items: Array<{
    dish_id: string;
    name: string;
    price: number;
    quantity: number;
    added_by: string;
  }>;
}

export default function GroupRoomPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const { token, user, setPreview, refreshCart } = useTwiggy();

  const [group, setGroup] = useState<GroupData | null>(null);
  const [dishId, setDishId] = useState("D0001");
  const [addedBy, setAddedBy] = useState("Friend");
  const [msg, setMsg] = useState<string | null>(null);

  const loadGroup = async () => {
    const res = await fetch(`${GO_SERVER_URL}/api/group/${params.code}`);
    if (res.ok) {
      const json = (await res.json()) as { group: GroupData };
      setGroup(json.group);
    }
  };

  useEffect(() => {
    loadGroup();
  }, [params.code]);

  const addItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await fetch(`${GO_SERVER_URL}/api/group/${params.code}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dish_id: dishId.trim().toUpperCase(), quantity: 1, added_by: addedBy }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(`Blocked: ${json.message || json.error}`);
      return;
    }
    setGroup(json.group);
    setMsg("Added to group order!");
  };

  const checkoutGroup = async () => {
    if (!token) return;
    setMsg(null);
    const res = await fetch(`${GO_SERVER_URL}/api/group/${params.code}/checkout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.message || json.error);
      return;
    }
    setPreview(json);
    await refreshCart();
    router.push("/app");
  };

  return (
    <div className="min-h-screen bg-[#F7F5EE] text-[#141414]">
      <TwiggyNav />
      <main className="mx-auto max-w-3xl px-4 py-8 pb-20 sm:px-6">
        {!group ? (
          <div className="rounded-3xl bg-white p-8 text-center text-sm font-bold">
            Loading group room {params.code}...
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-3xl bg-[#005C47] p-6 text-white">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-[#E0F354]">
                    Group Room · Host: {group.host_name}
                  </span>
                  <h1 className="mt-1 font-mono text-2xl font-black">{group.code}</h1>
                  {group.restaurant_name && (
                    <p className="text-xs text-white/80">Locked to {group.restaurant_name}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(window.location.href);
                    setMsg("Group link copied!");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#E0F354] px-4 py-2 text-xs font-black text-[#141414]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Share Link
                </button>
              </div>
            </div>

            {msg && (
              <div className="rounded-2xl border border-[#005C47]/20 bg-[#E0F354] px-4 py-2.5 text-xs font-bold">
                {msg}
              </div>
            )}

            <form
              onSubmit={addItem}
              className="flex flex-wrap gap-2 rounded-2xl border border-black/10 bg-white p-4"
            >
              <input
                type="text"
                value={addedBy}
                onChange={(e) => setAddedBy(e.target.value)}
                placeholder="Your name"
                className="w-32 rounded-xl border border-black/15 bg-[#F7F5EE] px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={dishId}
                onChange={(e) => setDishId(e.target.value)}
                placeholder="Dish ID (e.g. D0001)"
                className="flex-1 rounded-xl border border-black/15 bg-[#F7F5EE] px-3 py-2 font-mono text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-full bg-[#FD550A] px-5 py-2 text-xs font-black uppercase text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Item
              </button>
            </form>

            <div className="rounded-3xl border border-black/10 bg-white p-6">
              <h2 className="text-base font-black">Group Cart ({group.items.length})</h2>
              {group.items.length === 0 ? (
                <p className="mt-2 text-xs text-[#5C5B55]">No items yet. Add a dish ID above!</p>
              ) : (
                <div className="mt-3 divide-y divide-black/10">
                  {group.items.map((it, idx) => (
                    <div key={`${it.dish_id}-${idx}`} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <span className="font-bold">{it.name}</span>
                        <span className="ml-2 rounded-full bg-[#F7F5EE] px-2 py-0.5 text-[10px] font-bold text-[#005C47]">
                          by {it.added_by}
                        </span>
                      </div>
                      <span className="font-bold">₹{it.price} × {it.quantity}</span>
                    </div>
                  ))}
                </div>
              )}

              {user && user.id === group.host_user_id && group.items.length > 0 && (
                <button
                  type="button"
                  onClick={checkoutGroup}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-[#005C47] py-3 text-xs font-black uppercase text-white hover:bg-[#004535]"
                >
                  <ShoppingBag className="h-4 w-4" />
                  Host Checkout &amp; Preview Order
                </button>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
