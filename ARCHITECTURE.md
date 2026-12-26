# Twiggy Genie — System Architecture

## 1. High-Level Topology
```text
[External MCP Client: Claude / Cursor / Eval Judge] ──(Bearer JWT)──► POST /mcp (Go Fiber v3)
                                                                            │
[Genie Next.js UI + Voice + Hinglish] ──► POST /api/chat ───────────────────┤ (Same 8 MCP tools)
                                                                            ▼
                                                           [Deterministic Guardrail & Commerce Core]
                                                           • Phase 1: Hard Feasibility (Diet Lattice, A*(d), Closed, True-Total Budget)
                                                           • Phase 2: Pareto Utility + Bayesian Rating + MMR Diversity
                                                           • Cryptographic 5-Predicate HMAC Confirmation Gate
                                                           • 3-Layer Prompt Injection Defense (Sanitizer + Spotlighting + Provenance)
                                                                            │
                                                                            ▼
                                                           [Thread-Safe Store (data/*.json) + Neon Postgres Schema]
```

## 2. Core Algorithmic & Security Invariants

### A. Zero-Trust Cryptographic State Binding (`preview_order` -> `place_order`)
`place_order` never trusts prompt memory. `preview_order` computes a canonical SHA-256 `cartHash` over sorted `(dish_id, quantity, price)` tuples and `restaurant_id`, and mints an HMAC-SHA256 `confirmation_id` containing `(user_id, cart_hash, total_inr, requires_high_value, expires_at, nonce)`. At `place_order`, 5 predicates are checked atomically:
1. **Authenticity:** HMAC signature matches under server secret.
2. **Principal Binding:** `user_id` matches the authenticated Bearer JWT.
3. **Freshness & Replay Protection:** `now <= expires_at` (300s TTL) and `nonce` has not been consumed.
4. **Zero-TOCTOU Integrity:** Live `cartHash` and `total_inr` match the preview, and the restaurant is still open.
5. **High-Value Step-Up:** Totals `> ₹2,000` require explicit `confirm_high_value: true`.

### B. Constrained Multi-Objective Optimization (CMOP)
1. **Hard Feasibility Closure:** Filters out closed restaurants, diet violations (`Jain < Veg < Eggetarian < Non-Veg`), transitive allergen closure $A^*(d)$ (explicit allergens + compound dish-name keywords), and true-total budget ($p_d + 5\%\text{ GST} + ₹30\text{ delivery} \le B_{\text{eff}}$).
2. **Pareto + MMR Re-Ranking:** Scores feasible dishes on Bayesian-smoothed rating, road-tortuosity ETA ($\rho = 1.35, v = 22\text{ km/h}$), price utility, spice match, IST time-of-day prior, and exponentially decayed preference memory $M(u, d)$, then applies Maximal Marginal Relevance ($\lambda = 0.7$) for restaurant/dish diversity.

### C. Serverless-Deterministic Order Lifecycle
Order status advances monotonically from `placed_at` (`0–15s PLACED`, `15–30s ACCEPTED`, `30–60s PREPARING`, `60–90s OUT_FOR_DELIVERY`, `>90s DELIVERED`) and streams live to the UI via `GET /api/orders/:id/stream` (SSE). `cancel_order` is permitted only in `PLACED` or `ACCEPTED`.

### D. Ask-vs-Act Dialogue Policy
Genie backfills `city`, `diet`, `allergens`, and `budget` from the user profile. If a query specifies at least one dish/cuisine/spice/budget/ETA constraint, it acts immediately; if completely underspecified (e.g. `"something nice"`), it asks **one** clarifying question and never asks twice in a row.
