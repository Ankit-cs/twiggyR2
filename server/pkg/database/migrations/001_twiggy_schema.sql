-- Twiggy Genie Neon PostgreSQL Schema (optional DB persistence)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  diet TEXT NOT NULL DEFAULT 'veg',
  allergens TEXT[] NOT NULL DEFAULT '{}',
  budget INTEGER NOT NULL DEFAULT 500,
  is_eval_user BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS restaurants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  cuisine TEXT NOT NULL,
  description TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  rating DOUBLE PRECISION NOT NULL,
  open_hours TEXT NOT NULL,
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  price_band INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS dishes (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
  name TEXT NOT NULL,
  veg_type TEXT NOT NULL,
  jain_friendly BOOLEAN NOT NULL DEFAULT FALSE,
  spice_level INTEGER NOT NULL,
  allergens TEXT[] NOT NULL DEFAULT '{}',
  price INTEGER NOT NULL,
  prep_minutes INTEGER NOT NULL,
  rating DOUBLE PRECISION NOT NULL
);

CREATE TABLE IF NOT EXISTS carts (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  restaurant_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cart_items (
  id TEXT PRIMARY KEY,
  cart_id TEXT NOT NULL REFERENCES carts(user_id) ON DELETE CASCADE,
  dish_id TEXT NOT NULL REFERENCES dishes(id),
  name TEXT NOT NULL,
  price INTEGER NOT NULL,
  quantity INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
  restaurant_name TEXT NOT NULL,
  subtotal_inr INTEGER NOT NULL,
  delivery_fee_inr INTEGER NOT NULL,
  total_inr INTEGER NOT NULL,
  eta_minutes INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'PLACED',
  cancelled_at TIMESTAMPTZ,
  cancel_reason TEXT,
  placed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  dish_id TEXT NOT NULL,
  name TEXT NOT NULL,
  price INTEGER NOT NULL,
  quantity INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS used_confirmations (
  nonce TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL
);
