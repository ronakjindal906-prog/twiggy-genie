# Architecture

~~~mermaid
flowchart LR
  UI[Genie browser] --> Chat[Chat endpoint]
  Chat --> Planner[Deterministic planner]
  Client[MCP client] --> MCP[HTTP JSON-RPC endpoint]
  Planner --> Tools[Shared tool dispatch]
  MCP --> Tools
  Tools --> Commerce[Commerce instance]
  Commerce --> Data[Restaurant and dish JSON]
  Commerce --> State[Cart, previews and orders]
  State --> Store[PostgreSQL when configured]
  UI --> Status[Order status endpoint]
  Status --> Tools
~~~

## Components

- `commerce.js` owns catalogue queries, delivery estimates, cart changes, checkout snapshots and simulated order status.
- `tools.js` defines input and output schemas and maps tool calls to commerce operations.
- `mcp-server.js` registers **exactly the 8 external tools** (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`) with the official `@modelcontextprotocol/sdk` using Streamable HTTP transport and Bearer authentication. Internal web helpers `update_cart` and `order_history` are not exposed over MCP.
- `storage/commerce-store.js` provides Neon/PostgreSQL persistence for versioned commerce snapshots (with optimistic locking) when `DATABASE_URL` is configured.
- `api/dispatch.js` and `serverless/route-adapter.js` consolidate all `/api/*` and `/mcp` routes into **one** Vercel Serverless Function (staying within the Hobby 12-function limit), preserving HTTP methods, request bodies, headers, NDJSON/SSE streaming, and `__tg_route` parameter validation.
- `genie.js` parses supported English and Hinglish phrases, chooses ranked eligible candidates, enforces explicit checkout confirmation (plus higher-total acknowledgement for conversational limits, profile budget, or ₹2,000+), and manages multi-order cancellation disambiguation via persisted `c.clarification` state.
- `server.js` serves HTTP endpoints, security headers (`x-content-type-options: nosniff`, `x-frame-options: DENY`, `referrer-policy`, `permissions-policy`, `cache-control: no-store`), auth rate limiting, safe DB error redaction, and a `res.headersSent` post-header error guard that cleanly terminates failed streams without crashing the Node.js process.
- `web/src` contains the React interface, API adapter, chat, cart and delivery timeline.
- `food-photos.json` records local photo attribution. `scripts/generate-photo-credits.mjs` generates the credits page. Related photos are labelled as representative.
- `eval.js` runs the supplied examples and writes the measured report.

## Data model

Restaurant records contain city, coordinates, cuisine, rating and open status. Each dish references a restaurant and carries price, dietary classification, allergens, spice and prep time. A cart maps dish IDs to quantities and permits one restaurant at a time. A preview stores a cart snapshot and expiry. An order stores the snapshot, creation time and status.

## Lifecycle

The simulator advances from `PLACED` to `ACCEPTED`, `PREPARING`, `OUT_FOR_DELIVERY` and `DELIVERED` at twelve-second intervals. Cancellation is available during `PLACED` and `ACCEPTED`, with strict server-side ownership and live-status revalidation. When multiple active orders exist, Genie never guesses—it persists a pending `c.clarification` selection listing short IDs, dish names, restaurants, totals, and statuses until the user explicitly chooses an order. The `/api/order-events` SSE stream publishes status changes to the timeline and chat with `retry: 3000` and disconnect cleanup on both `req` and `res`. The browser reconnects after interruption, restores active orders on refresh/login, and offers a manual refresh and Cancel Order button.

## Trade-offs

The deterministic planner is inexpensive (`₹0` model cost) and reproducible. Its phrase matching has limited language coverage and asks for clarification when intent is ambiguous. The dataset has static open flags and allergen labels, which cannot establish real-world food safety. With `DATABASE_URL` configured (as in Vercel Production on Neon PostgreSQL), auth sessions and commerce state persist across restarts and between REST and MCP channels; without it, local development falls back to in-memory state. Production commit `efdeb08` is deployed and `Ready` at `https://twiggy-genie-sigma-ten.vercel.app` (verified by `21/21` live production smoke checks). The in-memory auth rate limiter is per serverless instance; pair with Vercel Firewall WAF rules for globally distributed rate limiting.
