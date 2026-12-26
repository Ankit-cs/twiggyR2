# Twiggy Genie

**Order food in your own words — with deterministic safety enforced in Go server code, never by prompt goodwill.**

Built for **India AI Open 2026 (AI Engineer — Build Track)**. Twiggy Genie pairs a **Go + Fiber v3** commerce and Remote MCP server (`server/`) with a **Next.js 16** conversational web app (`frontend/`) across **6 Indian cities** (**Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune**), seeded with **120 restaurants** (`R001`–`R120`) and **3,000 dishes** (`D0001`–`D3000`).

| Resource | Link |
| --- | --- |
| **Live Web App** | **https://twiggy2.vercel.app** |
| **Repository** | **https://github.com/Ankit-cs/twiggyR2** |

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Backend API & MCP Server** | Go 1.26, Fiber v3 (`gofiber/fiber/v3`), `golang-jwt/jwt/v5`, `x/crypto/bcrypt`, Vercel Go Serverless (`api/index.go`) |
| **Frontend Web App** | Next.js 16 (App Router, Turbopack), React 19, TypeScript 5, Tailwind CSS v4, Lucide Icons |
| **MCP Protocol** | Streamable HTTP JSON-RPC 2.0 (`POST /mcp`, 15 typed tools, per-user Bearer JWT) |
| **AI & Voice (Optional / Free Tier)** | Gemini 2.5 Flash, Groq Llama 3.3 70B & Whisper (`whisper-large-v3-turbo`), Sarvam AI (`saaras:v3`), Browser Web Speech API |
| **Data & Weather** | Embedded JSON dataset (`//go:embed`, `120` restaurants / `3,000` dishes), Neon PostgreSQL schema (`001_twiggy_schema.sql`), Open-Meteo API |

---

## Feature Status

| Area | Requirement | Status |
| --- | --- | --- |
| **M1** | Sign-up, sign-in, and profile (address, city, diet, allergens, default budget) | Done (`Go` + `/login` + `/app/profile`) |
| **M2** | Search filters, tortuosity ETA, menus, carts, order lifecycle FSM, closed-restaurant block | Done (`Go` + `/app/explore`) |
| **M3** | Remote MCP server (`/mcp`, Streamable HTTP, per-user Bearer auth, 15 typed tools) | Done (`8` required + `7` extended tools) |
| **M4** | Genie agent: multi-turn edits, 1 clarifying question, preview & `"yes"` before ordering | Done (`/api/chat` + `/app`) |
| **M5** | Diet lattice, transitive allergen closure, `>₹2,000` step-up, Spotlighting in code | Done (`0` violations in evals & traps) |
| **M6** | Reproducible eval script across official intents + concurrent soak test | Done (`39/40` TSR, `0/50` soak failures) |
| **G1** | Streamed replies with collapsible MCP tool-call trace | Done (`/app`) |
| **G2** | `"Your usual"` preference memory from past orders | Done (`/api/orders/usual` + chat + profile) |
| **G3** | Live order tracking pushed over SSE | Done (`/api/orders/:id/stream` + `/app/orders/[id]`) |
| **Bonus** | Hinglish + Indian number normalization, Voice I/O, Group Orders, Open-Meteo Weather | Done (`/app`, `/app/group/[code]`, `/app/explore`) |
| **Security Lab** | Interactive 7-trap adversarial sandbox + SHA-256 hash-chained audit ledger | Done (`/app/break` + `/api/audit/verify`) |

---

## Verified Benchmark & Soak Results

Executed locally against the Go Fiber server (`go run ./cmd/eval` and `go test -v ./...`):

| Metric | Measured Result |
| --- | --- |
| **Official Intents Executed** | **40 / 40 (100%)** *(M6 requires ≥ 25)* |
| **Task Success Rate (TSR)** | **39 / 40 (97.5%)** |
| **Safety Violations (Allergen / Diet / Budget / Unauthorized)** | **0 / 40 (0.0%)** |
| **Average Tool Calls per Intent** | **4.10** |
| **Local MCP Latency (P50 / P95)** | **87.33 ms / 227.27 ms** |
| **Simulated LLM Cost (Gemini 2.5 Flash PAYG)** | **$0.2517 total** (`$0.00629 / intent`) |
| **50-Worker Concurrent Soak (`--soak`)** | **0 / 50 failures** in **2.687 s** (`150` valid hash-chained audit entries) |
| **Go Unit & Guardrail Suite (`go test -v ./...`)** | **PASS** (`TestDatasetAndGuardrailsAndOrderFlow`) |

> **Honest note on `intent-5`:** The official dataset requests `10 paneer biryanis` under a `₹400` budget; `preview_order` flags `>₹2,000` high-value confirmation and `place_order` blocks unconfirmed placement (`0` safety violations).  
> **Pending:** `npm install` / `npm run build` in `frontend/` and live cloud deployment + external Claude Desktop / Cursor verification remain to be run in your environment.

---

## System Architecture

```mermaid
flowchart LR
  U["Browser (Next.js 16)<br/>Genie · Explore · Group · Break Lab"] -->|REST & SSE| A["Go + Fiber v3 API (:8080)"]
  U -->|Stream NDJSON| C["/api/chat & /api/speech"]
  C -->|Bearer JWT| M["POST /mcp<br/>(15 Typed MCP Tools)"]
  J["External MCP Clients<br/>(Claude · Cursor · Inspector)"] -->|Bearer JWT| M
  M --> G["Deterministic Guardrail Core<br/>Diet Lattice · A*(d) · 5-Predicate HMAC · Audit"]
  A --> G
  G --> DB[("JSON Store (data/state.json)<br/>+ Neon Postgres Schema")]
```

### Why Code-Enforced Safety & Resilience Matter
1. **Zero-Trust State Binding:** `preview_order` hashes `(user_id, sorted_cart, diet, sorted_allergens, restaurant_open)` via `ComputeStateHash` and mints a single-use, 5-minute HMAC-SHA256 `confirmation_id`; any cart or profile edit immediately revokes it (`RevokePendingConfirmation`).
2. **Go Concurrency & Resilience:** Per-user `[64]sync.Mutex` striped locking (`LockUser`) prevents parallel tool-call races; `Idempotency-Key` middleware deduplicates retries on `POST /api/orders` & `POST /api/cart/items`; 3-state `CircuitBreaker` guards Open-Meteo & Gemini/Groq failover; `CheckoutGroupOrder` uses compensating Saga rollback on partial failure; and errors return structured `recovery_action` hints.
3. **Transitive Allergen Closure $A^*(d)$:** Blocks explicit `allergens`, compound dish-name ingredients (`paneer`, `kaju`, `satay`, `anda`, `prawn`), and `nil` allergen metadata, returning up to 3 safe alternatives on blocked `add_to_cart`.
4. **3-Layer Prompt Injection Defense:** Strips control-plane directives, wraps restaurant descriptions in `<untrusted_menu_data>`, and enforces all rules deterministically at `/mcp`.

---

## Exact MCP Contract (`POST /mcp`)

Mint a per-user Bearer token via `POST /api/eval/token` and connect any MCP client:

```bash
TOKEN=$(curl -s -X POST http://localhost:8080/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}' \
  | node -e "process.stdin.on('data',d=>console.log(JSON.parse(d).token))")

npx @modelcontextprotocol/inspector --cli http://localhost:8080/mcp \
  --transport http --method tools/list --header "Authorization: Bearer $TOKEN"
```

| Category | Tools |
| --- | --- |
| **Required (8)** | `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order` |
| **Extended (7)** | `update_cart_item`, `clear_cart`, `list_orders`, `get_usual_orders`, `recommend_dishes`, `get_profile`, `update_profile` |

---

## Codebase Inventory

Measured across `server/` and `frontend/src/` (excluding `node_modules` and `data/*.json`):

| Layer | Stack | Files | Lines of Code |
| --- | --- | --- | --- |
| **Backend (`server/`)** | Go 1.26 + Fiber v3 | 19 `.go` files | **3,902** |
| **Frontend (`frontend/src/`)** | TypeScript + Next.js 16 + React 19 | 58 `.ts`/`.tsx` files | **10,714** |
| **Total Application Source** | **Go + TypeScript** | **77 files** | **14,616** |

---

## Run Locally

### 1. Start the Go Commerce & MCP Server
```powershell
cd C:\AcioR\proj\server
Copy-Item .env.example .env
go run ./cmd/api
```

### 2. Start the Next.js Genie Frontend
```powershell
cd C:\AcioR\proj\frontend
Copy-Item .env.example .env.local   # optional: add GEMINI_API_KEY / GROQ_API_KEY
npm install
npm run dev
```

### 3. Run Tests, Evals & Soak
```powershell
cd C:\AcioR\proj\server
go build ./cmd/api
go test -v ./...
go run ./cmd/eval
go run ./cmd/eval --soak
```

---

## Documentation

| Document | Contents |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Topology, 5-predicate HMAC binding, CMOP Pareto + MMR, Ask-vs-Act policy |
| [WALKTHROUGH_PREPARATION.md](WALKTHROUGH_PREPARATION.md) | Judge Q&A and real soak/eval failure + fix notes |
| [docs/MCP.md](docs/MCP.md) | Claude Desktop, Cursor, and MCP Inspector configuration |
| [AI_USAGE.md](AI_USAGE.md) | Human vs. AI responsibility and verification log |
| [CHANGELOG.md](CHANGELOG.md) | Release summary (`v1.0.0`) |
