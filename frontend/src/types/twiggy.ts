export type DietType = "veg" | "jain" | "eggetarian" | "nonveg";

export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  diet: DietType;
  allergens: string[];
  budget: number;
  created_at: string;
}

export interface RestaurantSummary {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  distance_km: number;
  eta_minutes: number;
  matching_dishes_count: number;
}

export interface DishItem {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
  eta_minutes?: number;
  estimated_total_inr?: number;
  safe_for_user?: boolean;
  restriction_reason?: string;
}

export interface RecommendedDish extends DishItem {
  restaurant_name: string;
  cuisine: string;
  bayesian_rating: number;
  utility_score: number;
}

export interface CartItem {
  dish_id: string;
  restaurant_id: string;
  name: string;
  price: number;
  quantity: number;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  prep_minutes: number;
}

export interface CartView {
  user_id: string;
  restaurant_id?: string;
  restaurant_name?: string;
  restaurant_is_open: boolean;
  items: CartItem[];
  subtotal_inr: number;
  tax_inr: number;
  delivery_fee_inr: number;
  total_inr: number;
  budget_ceiling_inr?: number;
  distance_km: number;
  eta_minutes: number;
  exceeds_user_budget: boolean;
  requires_high_value_confirmation: boolean;
  updated_at: string;
}

export interface PreviewOrderResponse {
  confirmation_id: string;
  expires_at: string;
  restaurant_id: string;
  restaurant_name: string;
  items: CartItem[];
  subtotal_inr: number;
  tax_inr: number;
  delivery_fee_inr: number;
  total_inr: number;
  eta_minutes: number;
  user_budget_inr: number;
  budget_warning?: string;
  requires_high_value_confirmation: boolean;
  high_value_threshold_inr: number;
  message: string;
}

export interface Order {
  id: string;
  user_id: string;
  restaurant_id: string;
  restaurant_name: string;
  items: Array<{
    dish_id: string;
    name: string;
    price: number;
    quantity: number;
  }>;
  subtotal_inr: number;
  tax_inr: number;
  delivery_fee_inr: number;
  total_inr: number;
  eta_minutes: number;
  status: OrderStatus;
  cancelled_at?: string;
  cancel_reason?: string;
  placed_at: string;
}

export interface ToolTrace {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
  isError?: boolean;
  durationMs: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  plan?: string;
  review?: string;
  toolTraces?: ToolTrace[];
  preview?: PreviewOrderResponse | null;
  createdAt: string;
}
