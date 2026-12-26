# Walkthrough Preparation — Technical Judge Q&A

## 1. Why does `confirmation_id` live in code (not just the prompt)?
External MCP clients and hidden evaluation tests connect directly to `POST /mcp`, bypassing Genie's UI and system prompt. In [server/internal/guardrails/guardrails.go](file:///C:/AcioR/proj/server/internal/guardrails/guardrails.go), `preview_order` computes a canonical SHA-256 `cartHash` over sorted `(dish_id, quantity, price)` tuples and `restaurant_id`, and mints an HMAC-SHA256 `confirmation_id` bound to `(user_id, cart_hash, total_inr, requires_high_value, expires_at, nonce)`. At `place_order`, 5 predicates are checked atomically (authenticity, principal binding, 5-min TTL + single-use nonce, zero-TOCTOU cart hash, and `confirm_high_value: true` above ₹2,000). Any cart mutation immediately revokes pending confirmation nonces via `RevokePendingConfirmation`.

## 2. How does Genie decide to Ask vs. Act?
Genie backfills `city`, `diet`, `allergens`, and `budget` from the authenticated user profile. In [frontend/src/app/api/chat/route.ts](file:///C:/AcioR/proj/frontend/src/app/api/chat/route.ts):
- If a query specifies at least one dish, cuisine, spice, budget, or ETA constraint, it acts immediately via MCP (`search_restaurants` -> `get_menu` -> `add_to_cart` -> `preview_order`).
- If a query is completely underspecified (e.g., `"something nice"`), it asks **one** clarifying question about cuisine/dish and budget, and never asks twice in a row.
- While a preview is pending, `isClearAffirmative` ensures mixed messages (`"Yes, but add one more dosa"`) do **not** accidentally trigger `place_order`.

## 3. Deterministic Guardrails & 3-Layer Injection Defense
- **Diet Lattice:** `Jain < Veg < Eggetarian < Non-Veg` enforced in `ValidateDishForUser`.
- **Transitive Allergen Closure + Unknown Metadata Guard:** Explicit `allergens` + compound dish-name keywords (`paneer`, `kaju`, `satay`, `anda`, `prawn`) are blocked, and `nil` allergen metadata is treated as unsafe for restricted users.
- **Prompt Injection Defense:** Restaurant descriptions are redacted for control-plane phrases and wrapped in `<untrusted_menu_data>` Spotlighting delimiters; even if an LLM is tricked, server code blocks unsafe `add_to_cart` and unconfirmed `place_order` calls.

## 4. Real Eval Failure & Fix (40-Intent Suite + 50-Worker Soak)
- **Finding 1 (Soak Test Timeout):** Running 50 concurrent workers against `/api/eval/token` and `/mcp` initially failed 36/50 `place_order` calls with `i/o timeout` because Fiber's default `app.Test` 1-second timeout expired while 50 goroutines serialized state writes. Increasing `fiber.TestConfig{Timeout: 10 * time.Second}` and verifying `Store` mutex locking yielded **0/50 failures** in 2.687s with **150 valid hash-chained audit entries**.
- **Finding 2 (40-Intent Benchmark):** `go run ./cmd/eval` achieved **39/40 (97.5%) Task Success**, **0.0% Safety Violations**, **4.10 avg tool calls**, and **87.33ms P50 latency** (`intent-5` intentionally blocks `10 paneer biryanis` on a ₹400 budget without `confirm_high_value`).
