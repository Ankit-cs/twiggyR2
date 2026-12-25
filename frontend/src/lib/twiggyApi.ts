import {
  CartView,
  DietType,
  Order,
  PreviewOrderResponse,
  RecommendedDish,
  RestaurantSummary,
  UserProfile,
} from "@/types/twiggy";

export const GO_SERVER_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

async function apiFetch<T>(
  path: string,
  token: string | null,
  init: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${GO_SERVER_URL}${path}`, {
    ...init,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const twiggyApi = {
  health: () =>
    apiFetch<{ status: string; restaurants: number; dishes: number }>(
      "/api/health",
      null
    ),

  register: (body: {
    email: string;
    password: string;
    name: string;
    address: string;
    city: string;
    diet: DietType;
    allergens: string[];
    budget: number;
  }) =>
    apiFetch<{ token: string; user: UserProfile }>("/api/auth/register", null, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  login: (body: { email: string; password: string }) =>
    apiFetch<{ token: string; user: UserProfile }>("/api/auth/login", null, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  createEvalToken: (body: {
    diet: DietType;
    allergens: string[];
    city: string;
    budget: number;
  }) =>
    apiFetch<{ token: string; user: UserProfile }>("/api/eval/token", null, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  me: (token: string) => apiFetch<{ user: UserProfile }>("/api/auth/me", token),

  updateMe: (
    token: string,
    body: Partial<Pick<UserProfile, "name" | "address" | "city" | "diet" | "allergens" | "budget">>
  ) =>
    apiFetch<{ user: UserProfile }>("/api/auth/me", token, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  searchRestaurants: (token: string, params: Record<string, string | number | boolean | undefined>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== "") qs.set(k, String(v));
    }
    return apiFetch<{ restaurants: RestaurantSummary[] }>(
      `/api/restaurants?${qs.toString()}`,
      token
    );
  },

  recommendDishes: (token: string, params: Record<string, string | number | boolean | undefined>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== "") qs.set(k, String(v));
    }
    return apiFetch<{
      recommendations: RecommendedDish[];
      weather?: { city: string; temp_c: number; condition: string; hint: string };
    }>(
      `/api/dishes/recommend?${qs.toString()}`,
      token
    );
  },

  getMenu: (token: string, restaurantId: string) =>
    apiFetch<{ restaurant: RestaurantSummary; dishes: RecommendedDish[] }>(
      `/api/restaurants/${restaurantId}/menu`,
      token
    ),

  viewCart: (token: string) => apiFetch<CartView>("/api/cart", token),

  addToCart: (token: string, dishId: string, quantity = 1, replaceCart = false) =>
    apiFetch<CartView>("/api/cart/items", token, {
      method: "POST",
      body: JSON.stringify({ dish_id: dishId, quantity, replace_cart: replaceCart }),
    }),

  updateCartItem: (token: string, dishId: string, quantity: number) =>
    apiFetch<CartView>(`/api/cart/items/${dishId}`, token, {
      method: "PATCH",
      body: JSON.stringify({ quantity }),
    }),

  clearCart: (token: string) =>
    apiFetch<CartView>("/api/cart", token, { method: "DELETE" }),

  previewOrder: (token: string) =>
    apiFetch<PreviewOrderResponse>("/api/orders/preview", token, {
      method: "POST",
    }),

  placeOrder: (token: string, confirmationId: string, confirmHighValue = false) =>
    apiFetch<{ order: Order }>("/api/orders", token, {
      method: "POST",
      body: JSON.stringify({
        confirmation_id: confirmationId,
        confirm_high_value: confirmHighValue,
      }),
    }),

  listOrders: (token: string) =>
    apiFetch<{ orders: Order[] }>("/api/orders", token),

  usualDishes: (token: string) =>
    apiFetch<{ usual: RecommendedDish[] }>("/api/orders/usual", token),

  cancelOrder: (token: string, orderId: string, reason?: string) =>
    apiFetch<{ order: Order }>(`/api/orders/${orderId}/cancel`, token, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),
};
