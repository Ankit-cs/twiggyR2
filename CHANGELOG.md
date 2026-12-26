# Changelog

## v1.0.0 (2026-12-26)
- **Go + Fiber v3 Server (`server/`):**
  - Seeded with 120 restaurants (`R001`–`R120`) and 3,000 dishes (`D0001`–`D3000`).
  - Implemented `POST /api/eval/token`, email/password auth, and per-user isolated carts/orders.
  - Implemented 15 typed MCP tools at `POST /mcp` (Streamable HTTP JSON-RPC 2.0).
  - Implemented deterministic M5 guardrails: diet lattice, transitive allergen closure $A^*(d)$, unknown allergen metadata guard, tighten-only `budget_ceiling_inr`, 5-predicate HMAC `confirmation_id` with immediate revocation, Spotlighting + injection redaction, and SHA-256 hash-chained audit ledger.
  - Implemented Pareto + Bayesian + MMR + IST time-prior + Open-Meteo weather-aware dish recommendations, Hinglish + Indian number normalization, and Group Orders.
- **Next.js 16 Frontend (`frontend/`):**
  - Mandarin Orange / Forest Green / Crest Yellow citrus UI with `MobileTabBar`, FSSAI `DietBadge`, and `ConstraintProof`.
  - Streaming Genie chat (`/api/chat`) with visible MCP tool traces, `isClearAffirmative` mixed-intent guard, `"My usual"` preference memory, Haanji Hinglish mode, and hands-free Web Speech / Cloud Whisper+Gemini STT (`/api/speech`).
  - Live SSE order tracker (`/app/orders/[id]`), restaurant detail (`/app/restaurants/[id]`), Group Order rooms (`/app/group/[code]`), and 7-trap Security Lab (`/app/break`).
