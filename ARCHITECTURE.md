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
- `mcp-server.js` registers the eight external tools with the MCP SDK.
- `storage/commerce-store.js` provides PostgreSQL persistence for commerce snapshots when configured.
- `api/[...path].js` adapts the HTTP application for Vercel functions.
- `genie.js` parses supported phrases, chooses candidates and manages conversational checkout.
- `server.js` serves the browser and HTTP endpoints.
- `web/src` contains the React interface, API adapter, chat, cart and delivery timeline.
- `food-photos.json` records local photo attribution. `scripts/generate-photo-credits.mjs` generates the credits page. Related photos are labelled as representative.
- `eval.js` runs the supplied examples and writes the measured report.

## Data model

Restaurant records contain city, coordinates, cuisine, rating and open status. Each dish references a restaurant and carries price, dietary classification, allergens, spice and prep time. A cart maps dish IDs to quantities and permits one restaurant at a time. A preview stores a cart snapshot and expiry. An order stores the snapshot, creation time and status.

## Lifecycle

The simulator advances from PLACED to ACCEPTED, PREPARING, OUT_FOR_DELIVERY and DELIVERED at twelve-second intervals. Cancellation is available during the first two stages. The local `/api/order-events` stream publishes status changes to the timeline and chat. The browser reconnects after interruption and offers a manual refresh.

## Trade-offs

The deterministic planner is inexpensive and reproducible. Its phrase matching has limited language coverage and can ask for clarification even when a human could infer intent. The dataset has static open flags and allergen labels, which cannot establish real-world food safety. With `DATABASE_URL` configured, the application uses PostgreSQL-backed storage. Without it, the in-memory fallback loses state on restart. Hosted behavior remains unverified.
