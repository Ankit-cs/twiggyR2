# AI Usage Log

This project was built for **India AI Open 2026 (Round 2 — Twiggy Genie)** using AI-assisted engineering (Antigravity) paired with human architectural direction, code review, and live verification.

## Division of Responsibility
- **Architecture & Requirements:** Human-directed migration to a **Go + Fiber v3** backend (`server/`) and **Next.js 16** frontend (`frontend/`) with a Mandarin Orange / Forest Green / Crest Yellow citrus design system.
- **Safety & Invariants (Code-First):** All critical guardrails (diet lattice, transitive allergen closure, unknown-allergen rejection, tighten-only budget ceilings, 5-predicate HMAC confirmation tokens, single-use nonce revocation, Spotlighting, and hash-chained audit ledger) are deterministic Go code — never delegated to LLM prompts.
- **Real Eval & Soak Verification:**
  - `go test -v ./...` verified all unit/guardrail invariants.
  - `go run ./cmd/eval` executed all 40 official intents (`39/40` TSR, `0` safety violations).
  - `go run ./cmd/eval --soak` caught and fixed a 1-second Fiber `app.Test` timeout under 50 concurrent workers (`0/50` failures after fix, `150` verified hash-chained audit entries).
