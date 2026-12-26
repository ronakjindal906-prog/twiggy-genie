# Twiggy Genie — Completion Audit

## Competition requirements

The Round 2 brief requires a food-ordering application with user profiles, commerce operations, a remote Streamable HTTP MCP server, conversational Genie checkout, guardrails and an evaluation runner. The required MCP tools are:

- `search_restaurants`
- `get_menu`
- `add_to_cart`
- `view_cart`
- `preview_order`
- `place_order`
- `track_order`
- `cancel_order`

The evaluation-token endpoint must create a fresh user from a supplied diet, allergens, city and budget profile and return a token usable as the MCP bearer credential.

## Current implementation and evidence

| Requirement | Current status | Evidence / limitation |
| --- | --- | --- |
| M1 accounts and profiles | Implemented locally | Registration, login, password hashing, session authentication and per-user isolation; PostgreSQL-backed when configured |
| M2 commerce | Implemented locally | Dataset search, menu, filters, cart, preview and simulated order lifecycle |
| M3 MCP | Locally verified | Official SDK Streamable HTTP transport; bearer authentication; SDK client retrieved exactly the eight required tools |
| M4 Genie | Implemented locally | Deterministic planner, multi-turn state, clarification and preview-before-checkout flow |
| M5 guardrails | Locally tested | Dietary/allergen filtering, budget confirmation and untrusted restaurant-data handling |
| M6 evaluation | Locally run | 40 cases; 39 successes; one unverified; zero recorded constraint violations |
| Evaluation token | Locally verified | `/api/eval/token` returns a bearer token accepted by the local MCP endpoint |
| PostgreSQL | Locally verified | Neon migration and table checks; auth persistence and commerce snapshot checks reported successful |
| Frontend | Built locally | Vite production build passed |
| Hosting adapter | Locally checked | Hosting-layout smoke check passed; this is not a live Vercel test |
| Vercel deployment | Pending | No production deployment verified |
| External desktop MCP clients | Pending | Local official SDK client test passed; independent Claude/Cursor/Inspector validation remains outstanding |

## Automated checks completed

- `npm test`: 19/19 tests passed with `DATABASE_URL` configured.
- `npm run build`: passed.
- `npm run eval`: 40 cases, 39 successes, one unverified, zero recorded constraint violations.
- Average tool calls in the evaluation: 11.2.
- Average evaluation latency: approximately 1.9 ms in the reported run; machine-dependent.
- Estimated model cost: INR 0 because the deterministic planner makes no model calls.
- `node scripts/check-hosting-layout.mjs`: passed.
- `git diff --check`: passed.
- JavaScript syntax checks for `auth.js` and `server.js`: passed.
- Local Streamable HTTP MCP SDK-client check: passed; bearer authentication worked and exactly eight required tools were exposed.
- Neon checks: migration completed and expected database tables were found.

The evaluation result is not a claim of perfect semantic quality or hidden-test success. One case remains unverified. Local tests do not establish hosted behavior.

## Architecture and implementation notes

The application uses a React/Vite frontend, Node HTTP server, dataset-backed commerce layer, deterministic Genie planner and official MCP SDK Streamable HTTP transport.

PostgreSQL stores versioned commerce snapshots and authentication records when `DATABASE_URL` is configured. Session tokens are hashed before storage. The application has an in-memory fallback when a database URL is absent; that fallback is not durable.

The MCP endpoint exposes the eight required tools. The web application also uses internal cart-edit and order-history operations that are not part of the required external MCP tool list.

## Remaining release work

1. Deploy to Vercel and verify the actual public URL in an incognito session.
2. Confirm production and preview environment variables are configured correctly.
3. Run the evaluation-token and authenticated MCP checks against the hosted deployment.
4. Verify account isolation, checkout, persistence and tracking on the hosted runtime.
5. Independently test with a desktop MCP client or MCP Inspector if time permits.
6. Confirm the public GitHub repository, README, architecture documentation and AI usage log.
7. Check that no secrets or database credentials are committed.
8. Confirm the live link remains available for the required period.

## Submission description

Twiggy Genie is a conversational food-ordering workspace. Users can discover restaurants and dishes, apply dietary and allergen preferences, manage a cart and review an order preview before confirming checkout. A deterministic Genie planner coordinates the commerce operations, while the MCP server exposes the required tools over Streamable HTTP.

## Release status

**Local implementation and verification are substantially complete. Hosted deployment and end-to-end production verification are still pending.**

No production deployment or Git push is claimed by this audit.
