# Twiggy Genie

A local food-ordering workspace built from the supplied Twiggy dataset. Genie turns a request into a ranked meal, shows its tool activity, and waits for checkout confirmation. The same commerce functions are available through an HTTP JSON-RPC MCP endpoint.

The interface uses React and the exported components and styles from the [Lovable design](https://lovable.dev/projects/b0af5be1-d7df-44d3-ba0b-1dc262df4bde), adapted to the existing commerce API. Food photos are served locally. Where an exact match is unavailable, the menu labels a related image as a representative photo. Photo sources, authors and licenses are listed in the app’s Photo credits page and `food-photos.json`. Regenerate that page with `node scripts/generate-photo-credits.mjs`.

## Run locally

Install Node.js 22 or later, then install the project dependencies. No API key is required for the local demo.

~~~sh
npm install
npm start
~~~

Open http://127.0.0.1:3000. The start command builds the interface before starting the server. Set the PORT environment variable to change the port. The default listener is local only. After pulling UI changes, run `npm install` and restart.

For further design work, see `LOVABLE_NEXT_PROMPT.md`. The repository remains the source of truth and future Lovable exports should be reviewed before merging.

Try “order spicy food under 300”, then “make it two”, then “yes”. Try “my usual” after completing an order. Try “mujhe spicy veg food chahiye” and “haan” for the limited Hinglish flow. The sidebar shows the current cart and delivery timeline. Editing demo preferences resets the workspace.

## Verify

~~~sh
npm test
npm run eval
~~~

The evaluation runs all 40 supplied intents using fresh in-memory commerce instances and writes `eval-results.json`. The report records per-case outcomes, tool calls, latency and constraint violations. The planner makes no model calls, so estimated model cost is ₹0.

The latest run scored 34/40 structural successes with zero recorded constraint violations. One case has an expectation the evaluator does not measure and is counted as unverified. Five cases lack the requested matching preview for local paneer biryani, chicken biryani or dessert requests, including repeated cases. Timing varies by machine. The evaluator does not establish semantic quality or real-client compatibility. See each row’s `failures`, `violations` and `unverified` fields.

## Interfaces

The browser uses `POST /api/chat` with a JSON `text` field. Responses are newline-delimited JSON events for tool calls and the final result. `GET /api/cart` and `GET /api/profile` return the current demo state. `GET /api/order-events?order_id=...` streams simulated status changes to the local timeline and chat.

The MCP endpoint is `POST /mcp`. It implements JSON responses for initialization, tool discovery and tool calls, plus notification acknowledgement. Tool names are `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`, `update_cart` and `order_history`. The last two support quantity edits and recent-order memory.

Example local discovery request

~~~sh
curl -X POST http://127.0.0.1:3000/mcp -H "Content-Type: application/json" -H "Accept: application/json, text/event-stream" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
~~~

## Feature status

| Area | Status |
| --- | --- |
| Catalogue, filters, ETA, cart, order simulator | Implemented locally |
| Dietary and allergen checks | Implemented against dataset labels |
| Checkout preview and budget prompts | Implemented locally |
| Genie chat, tool trace, edits, timeline | Implemented locally |
| Hinglish | Limited transliterated phrases and confirmations |
| MCP | JSON-RPC HTTP implementation with automated HTTP checks |
| Account registration, login, per-user bearer tokens, eval token endpoint | Missing |
| Persistent database and deployment | Missing |
| Real MCP client validation | Unverified |

This is a single shared, in-memory demonstration. Restarting clears its state. It is not ready for a public deployment or submission against the authenticated hidden-test contract. No live link or public repository has been created.

## AI usage log

OpenAI Codex assisted with implementation, tests, evaluation and documentation. The runtime planner is deterministic and does not call an LLM. Review the source and results before describing your own contribution in the walkthrough.

## Walkthrough notes

- A checkout preview contains a cart snapshot and expires after five minutes. Editing the cart invalidates the preview.
- The planner asks for a dish or cuisine when the request is vague. It ranks qualifying dishes by rating, restaurant rating, ETA and price.
- A repeated evaluation failure exposed a city availability limitation. A future improvement is to offer explicitly labelled local alternatives while retaining the requested constraints.
- Delivery ETA uses great-circle distance and an assumed travel speed of 18 km/h. Actual road travel can differ.
- See `WALKTHROUGH.md` for a rehearsal outline and current limitations.
