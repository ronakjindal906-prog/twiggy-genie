# Twiggy Genie

A local food-ordering workspace built from the supplied Twiggy dataset. Genie turns a request into a ranked meal, shows its tool activity, and waits for checkout confirmation. The required commerce tools are also exposed through an authenticated Streamable HTTP MCP endpoint.

The interface uses React and the exported components and styles from the [Lovable design](https://lovable.dev/projects/b0af5be1-d7df-44d3-ba0b-1dc262df4bde), adapted to the existing commerce API. Food photos are served locally. Where an exact match is unavailable, the menu labels a related image as a representative photo. Photo sources, authors and licenses are listed in the app's Photo credits page and `food-photos.json`. Regenerate that page with `node scripts/generate-photo-credits.mjs`.

## Run locally

Install Node.js 22 or later, then install the project dependencies. No API key is required for the local demo.

~~~sh
npm install
npm start
~~~

Open http://127.0.0.1:3000. The start command builds the interface before starting the server. Set the PORT environment variable to change the port. The default listener is local only. After pulling UI changes, run `npm install` and restart.

For further design work, see `LOVABLE_NEXT_PROMPT.md`. The repository remains the source of truth and future Lovable exports should be reviewed before merging.

### Local configuration

The server reads `PORT`, `HOST` and `DATABASE_URL` from the process environment. Without `DATABASE_URL`, the demo uses in-memory state that is lost on restart. For a local PostgreSQL development database, configure `DATABASE_URL` in the terminal and run `node scripts/migrate-commerce.mjs` before starting the app. The migration is not run by `npm start`. See `storage/README.md` for persistence details.

To use a local environment file in PowerShell, copy the example only if `.env` does not already exist.

```powershell
if (-not (Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
```

For durable local development, set `DATABASE_URL` in your local `.env` to the connection string for a development PostgreSQL database. Leave it blank for the in-memory demo. Node does not automatically load `.env` with the npm scripts. To run the migration and start with the file, use

```powershell
node --env-file=.env scripts/migrate-commerce.mjs
npm run build
node --env-file=.env server.js
```

Run `npm test` and `npm run eval` from the project directory for tests and evaluation. `npm run build` builds the frontend. Use a development database only for local database-backed work.

### Reviewer accounts

There are no shared test credentials. Reviewers can create their own local account from the app's **Create account** screen, then use the login screen on subsequent visits.

`npm run build` builds the frontend into `web/dist`. `npm start` runs that build and starts the Node server. Set `HOST` or `PORT` in the environment when a different local listener is needed.

Try "order spicy food under 300"Â, then "make it two"Â, then "yes"Â. Try "my usual"Â after completing an order. Try "mujhe spicy veg food chahiye"Â and "haan"Â for the limited Hinglish flow. The sidebar shows the current cart and delivery timeline. Preferences can be edited in the workspace.

## Verify

~~~sh
npm test
npm run eval
~~~

The evaluation runs all 40 supplied intents using fresh in-memory commerce instances and writes `eval-results.json`. The report records per-case outcomes, tool calls, latency and constraint violations. The planner makes no model calls, so estimated model cost is INR 0.

The latest deterministic run on production release `efdeb08` recorded **47/47 tests passed**, **40/40 evaluation successes**, **0 unverified cases**, **0 constraint violations**, **16/16 walkthrough checks passed**, and **21/21 live production smoke checks passed** (with `0` production npm vulnerabilities). Timing varies by machine. These deterministic evaluation results cover the checks implemented in `eval.js` and do not establish LLM semantic quality. See each row's `failures`, `violations` and `unverified` fields in `eval-results.json`.

## Interfaces

The browser uses these application routes in addition to the MCP endpoint.

| Route | Purpose |
| --- | --- |
| `GET /api/cities`, `GET /api/catalog` | Available cities and the current catalogue |
| `GET /api/discover` | Featured dishes, optionally filtered by cuisine |
| `GET /api/cart`, `POST /api/tools/:name` | Read the cart or invoke a web commerce operation |
| `GET /api/profile`, `POST /api/profile` | Read or update preferences |
| `POST /api/chat` | Stream Genie replies and tool activity as newline-delimited JSON |
| `GET /api/order-events?order_id=...` | Stream simulated order status updates as server-sent events |

The supplied data lives in `restaurants.json` (120 restaurants), `dishes.json` (3,000 dishes) and `intents.json` (40 evaluation intents). The planner uses deterministic phrase matching and does not call an LLM.

- `POST /api/eval/token`: creates a fresh evaluation user and returns a bearer token. Supply a JSON profile containing `diet`, `allergens`, `city` and `budget`.
- `POST /mcp`: official Model Context Protocol SDK implementation using Streamable HTTP. Authenticate with `Authorization: Bearer <token>`.
- The externally exposed MCP tools are exactly: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
- Internal web operations `update_cart` and `order_history` are not exposed as additional MCP tools.

### Live deployment & reviewer quickstart

- **Live production URL**: https://twiggy-genie-sigma-ten.vercel.app
- **GitHub repository**: https://github.com/ronakjindal906-prog/twiggy-genie
- **Production commit**: `efdeb080ea6f881ee49aa3b9f4659f24486b1f3e` (`efdeb08`)
- **Hosting architecture**: Static React/Vite bundle (`web/dist`) on Vercel CDN + **1** Serverless Function (`api/dispatch.js` + `serverless/route-adapter.js`) handling all `/api/*` and `/mcp` traffic within the Vercel Hobby 12-function limit.

Reviewers can create their own account from the **Create account** screen on the live URL (no shared credentials are published), or obtain a fresh isolated evaluation bearer token via `POST /api/eval/token`:

    $profile = @{
        diet = "veg"
        allergens = @()
        city = "Pune"
        budget = 500
    }

    $result = Invoke-RestMethod -Uri "https://twiggy-genie-sigma-ten.vercel.app/api/eval/token" -Method Post -ContentType "application/json" -Body ($profile | ConvertTo-Json)

    $token = $result.token

Use `$token` as the `Authorization: Bearer <token>` header when connecting an MCP client to `https://twiggy-genie-sigma-ten.vercel.app/mcp` (or substitute `http://127.0.0.1:3000` for local runs). Keep tokens private.

## Feature status

| Area | Current status |
| --- | --- |
| M1 accounts and profiles | Registration, login, `scrypt` password hashing with dummy-hash unknown-user check, SHA-256 hashed bearer sessions, security headers, `no-store`, and strict per-user isolation backed by Neon PostgreSQL (`DATABASE_URL`) |
| M2 commerce | Dataset-backed restaurant search, menus, dietary/allergen/Jain filtering, closed-restaurant gating, distance-based ETA, cart, preview, and simulated order lifecycle |
| M3 MCP | Official `@modelcontextprotocol/sdk` Streamable HTTP endpoint at `/mcp`; verified live with bearer auth; **exactly 8** external tools exposed (`update_cart` and `order_history` are internal only) |
| M4 Genie | Deterministic conversational planner, multi-turn edits, restaurant alternatives, multi-order cancellation disambiguation, and explicit checkout confirmation |
| M5 guardrails | Dietary/allergen filtering, â‚¹2,000+ explicit confirmation, conversational budget messages, and untrusted restaurant-data handling (6 poisoned descriptions verified) |
| M6 evaluation | **40/40** cases passed, **0** unverified, **0** constraint violations (`task_success_rate: 1`, `estimated_model_cost_inr: 0`) |
| Persistence | Neon PostgreSQL verified live on `efdeb08` (auth sessions + cross-channel REST â†” MCP commerce state) |
| Vercel deployment | Live and `Ready` at https://twiggy-genie-sigma-ten.vercel.app (**1** Serverless Function: `api/dispatch.js`) |
| Live verification | **47/47** tests, **16/16** walkthrough, **21/21** production smoke checks (including live `/api/order-events` SSE and multi-order cancellation) |

The evaluation is a local deterministic test, not proof of semantic quality or hidden-test performance. The planner makes no model calls, so its estimated model cost is â‚¹0. Local database checks do not establish that the hosted deployment is correctly configured.

## AI usage log

OpenAI Codex assisted with implementation, tests, evaluation and documentation. The runtime planner is deterministic and does not call an LLM. Review the source and results before describing your own contribution in the walkthrough.

## Walkthrough notes

- A checkout preview contains a cart snapshot and expires after five minutes. Editing the cart invalidates the preview.
- The planner asks for a dish or cuisine when the request is vague. It ranks qualifying dishes by rating, restaurant rating, ETA and price.
- For unavailable dishes the planner can offer a related local alternative and wait for acceptance.
- Delivery ETA uses great-circle distance and an assumed travel speed of 18 km/h. Actual road travel can differ.
- See `WALKTHROUGH.md` for a rehearsal outline and current limitations.

## Round 2 release checklist

Before submission:
- Deploy the application and verify the actual public URL in an incognito session.
- Configure production and preview environment variables without exposing secrets.
- Verify `/api/eval/token` and authenticated Streamable HTTP MCP against the deployed service.
- Verify account isolation, checkout confirmation, persistence and order tracking on the hosted runtime.
- Confirm the public repository and README contain no credentials or private connection strings.
- Keep the live link available for the required period.

Do not treat local build, database or MCP tests as proof of a successful hosted deployment.
## Evaluation results

The latest deterministic evaluation on `efdeb08` recorded **40/40 successes**, **0 unverified cases**, and **0 constraint violations** (`task_success_rate: 1`, `10.75` average tool calls, `estimated_model_cost_inr: 0`). The runner reports per-case outcomes, tool calls, latency, and constraint violations in `eval-results.json`. It makes no LLM calls.

### Production release verification (`efdeb08`)

- **Tests (`npm test`)**: **47/47** passed, 0 failed.
- **Evaluation (`npm run eval`)**: **40/40** passed, 0 unverified, 0 constraint violations.
- **Walkthrough (`node scripts/walkthrough-local.mjs`)**: **16/16** passed.
- **Dependency audit (`npm audit --omit=dev`)**: **0** vulnerabilities.
- **Production smoke test** (`https://twiggy-genie-sigma-ten.vercel.app`): **21/21** passed across static assets, `/api/cities`, security headers, Neon auth, `/api/eval/token`, discovery/catalog, `/api/order-events` SSE, multi-order cancellation disambiguation, and the **8** MCP tools on `/mcp`.
- **Hosting layout**: Vite root is `web`, Vercel `outputDirectory` is `web/dist`, and `vercel.json` rewrites `/mcp` and `/api/:path(.*)` to the single consolidated function `api/dispatch.js` via `serverless/route-adapter.js` (with `includeFiles: "{restaurants.json,dishes.json,food-photos.json}"` and `__tg_route` spoofing guards). `DATABASE_URL` is configured as a secret in Vercel Production and Preview. See `storage/README.md` for persistence details.

After `npm run build`, run `node scripts/check-hosting-layout.mjs` for a local smoke check of the hosting adapter, built assets and cities API. This does not validate a Vercel deployment. Commerce persistence configuration and its current limits are documented in `storage/README.md`.
