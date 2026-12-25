"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { GO_SERVER_URL, twiggyApi } from "@/lib/twiggyApi";
import {
  CartView,
  DietType,
  Order,
  PreviewOrderResponse,
  UserProfile,
} from "@/types/twiggy";

interface TwiggyContextValue {
  token: string | null;
  user: UserProfile | null;
  cart: CartView | null;
  orders: Order[];
  activeOrder: Order | null;
  preview: PreviewOrderResponse | null;
  loading: boolean;
  setSession: (token: string, user: UserProfile) => void;
  logout: () => void;
  refreshCart: () => Promise<void>;
  refreshOrders: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  createQuickEvalSession: (profile?: {
    diet?: DietType;
    allergens?: string[];
    city?: string;
    budget?: number;
  }) => Promise<void>;
  setPreview: (p: PreviewOrderResponse | null) => void;
  setActiveOrder: (o: Order | null) => void;
}

const TwiggyContext = createContext<TwiggyContextValue | null>(null);

const TOKEN_KEY = "twiggy_genie_token";

export function TwiggyProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<CartView | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [preview, setPreview] = useState<PreviewOrderResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshCart = useCallback(async () => {
    if (!token) return;
    try {
      const c = await twiggyApi.viewCart(token);
      setCart(c);
    } catch {
      // ignore
    }
  }, [token]);

  const refreshOrders = useCallback(async () => {
    if (!token) return;
    try {
      const res = await twiggyApi.listOrders(token);
      setOrders(res.orders || []);
      if (res.orders?.length > 0) {
        const latest = res.orders[0];
        if (latest.status !== "DELIVERED" && latest.status !== "CANCELLED") {
          setActiveOrder(latest);
        }
      }
    } catch {
      // ignore
    }
  }, [token]);

  const refreshProfile = useCallback(async () => {
    if (!token) return;
    try {
      const res = await twiggyApi.me(token);
      setUser(res.user);
    } catch {
      // ignore
    }
  }, [token]);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) : null;
    if (!saved) {
      setLoading(false);
      return;
    }
    setToken(saved);
    twiggyApi
      .me(saved)
      .then((res) => {
        setUser(res.user);
      })
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (token && user) {
      refreshCart();
      refreshOrders();
    }
  }, [token, user, refreshCart, refreshOrders]);

  // G3: Live order status polling/SSE for active order
  useEffect(() => {
    if (!token || !activeOrder) return;
    if (activeOrder.status === "DELIVERED" || activeOrder.status === "CANCELLED") {
      return;
    }

    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(
          `${GO_SERVER_URL}/api/orders/${activeOrder.id}/stream`,
          {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
          }
        );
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
              if (parsed.order) {
                setActiveOrder(parsed.order);
                setOrders((prev) =>
                  prev.map((o) => (o.id === parsed.order.id ? parsed.order : o))
                );
              }
            }
          }
        }
      } catch {
        // stream closed or aborted
      }
    })();

    return () => controller.abort();
  }, [token, activeOrder?.id, activeOrder?.status]);

  const setSession = useCallback((newToken: string, newUser: UserProfile) => {
    localStorage.setItem(TOKEN_KEY, newToken);
    setToken(newToken);
    setUser(newUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setCart(null);
    setOrders([]);
    setActiveOrder(null);
    setPreview(null);
  }, []);

  const createQuickEvalSession = useCallback(
    async (profile?: {
      diet?: DietType;
      allergens?: string[];
      city?: string;
      budget?: number;
    }) => {
      const res = await twiggyApi.createEvalToken({
        diet: profile?.diet ?? "veg",
        allergens: profile?.allergens ?? ["peanuts"],
        city: profile?.city ?? "Bengaluru",
        budget: profile?.budget ?? 500,
      });
      setSession(res.token, res.user);
    },
    [setSession]
  );

  return (
    <TwiggyContext.Provider
      value={{
        token,
        user,
        cart,
        orders,
        activeOrder,
        preview,
        loading,
        setSession,
        logout,
        refreshCart,
        refreshOrders,
        refreshProfile,
        createQuickEvalSession,
        setPreview,
        setActiveOrder,
      }}
    >
      {children}
    </TwiggyContext.Provider>
  );
}

export function useTwiggy() {
  const ctx = useContext(TwiggyContext);
  if (!ctx) {
    throw new Error("useTwiggy must be used within TwiggyProvider");
  }
  return ctx;
}
