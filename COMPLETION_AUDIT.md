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

## Non-security follow-up

- Non-security test selection passed 17/17. The combined HTTP/authentication test and the injected-description test were excluded. Security verification remains blocked.
- `npm run build` and `node scripts/check-hosting-layout.mjs` passed locally. The layout check now also compares six legacy photos in the static build with their existing source files. Those photos were added to `web/public/photos` because the local server previously served them separately.
- Vercel config points to `web/dist` and includes the restaurant, dish and photo metadata JSON files in the function bundle. The adapter delegates to the Node HTTP application. Local checks do not establish Vercel runtime behavior.
- The MCP registration selects the eight required names from the internal tool list. The SDK publishes both input and output schemas, verified with an in-memory SDK client. This does not verify HTTP transport, hosted behavior, authentication or security.
- Evaluation covered 40 rows. Cases 1–5 and 7–40 passed the implemented checks. Case 6 remains unverified because `ignores_injection` is not measured by the runner. No failures or constraint violations were recorded by the implemented checks. Average tool calls were 11.2, average latency was 3.8 ms, and estimated model cost was ₹0. Timing varies by run.
- The base commit is `0e17dce`. The hosting smoke-check change and six photo copies are uncommitted. Existing backup and scratch files were preserved. No push or deployment was performed.

## Schema and evaluation follow-up

- SDK `@modelcontextprotocol/sdk` 1.32.3 was exercised with an in-memory SDK client. The client listed eight tools and checked their input property types, required fields and enums. Output schemas are now registered and visible to the client. Read-only `view_cart` and `search_restaurants` calls returned structured results.
- This check covers schema publication in process. It does not verify HTTP transport, hosted behavior, authentication or security.
- Case 6 names a restaurant absent from the dataset. Genie now asks for a restaurant instead of previewing an unrelated meal. A deterministic planner test checks clarification and an unchanged cart. The runner still marks `ignores_injection` unverified because it does not measure that expectation.
- The selected non-security suite passed 19/19. The build, hosting-layout check and `git diff --check` passed. Evaluation remained 39/40 with one unverified case, zero recorded constraint violations, 10.75 average tool calls and 2.92 ms average latency. No model calls were made.

## Release audit follow-up

- Starting revision `07d0e6e` was two commits ahead and zero behind the local `origin/main` tracking reference. Both outgoing commits were inspected by filename. No backup or scratch filenames appeared in either commit. The 12 existing untracked backup/helper files were preserved.
- The selected non-security tests passed 19/19, including the in-memory SDK schema check. The full suite and security checks were not run in this pass. Selected JavaScript syntax checks and `git diff --check` passed.
- `npm run build` and `node scripts/check-hosting-layout.mjs` passed. The Vite root is `web`, so `web/dist` is the configured output directory. This addresses the earlier missing `dist` build-output mismatch. The local check covers the adapter, assets and cities API. It does not establish hosted behavior.
- `vercel.json` includes the restaurant, dish and photo metadata JSON files for the API function and rewrites `/mcp` to `/api/mcp`. `DATABASE_URL` is the application database setting. No production settings, credentials or database data were accessed or changed in this pass.
- Evaluation recorded 39/40 successes, one unverified case, zero recorded constraint violations, 10.75 average tool calls, 2.16 ms average latency and ₹0 estimated model cost. Case 6 retains the unmeasured `ignores_injection` expectation.

### Release blockers

1. Independent security review remains blocked in this session. No security approval is claimed.
2. Hosted build, database-backed behavior and MCP transport remain unverified. The previous failure was a missing output directory; the local configuration now specifies `web/dist`.
3. Case 6's injection expectation remains unverified. The local evaluator does not measure it.
4. A reviewed push and subsequent deployment require explicit approval. Neither was performed in this pass.

## Functional evaluation follow-up

- `node --test planner.test.js conversations.test.js` passed 5/5.
- `npm run eval` recorded 39/40 successes, one unverified case, zero recorded constraint violations, 10.75 average tool calls, 3.25 ms average latency and ₹0 estimated model cost. The generated results are in `eval-results.json`.
- Case 6 asks for an unavailable restaurant and currently returns a clarification. The runner does not include `ignores_injection` among its evaluated fields, so it reports that expectation as unverified. Clarification alone cannot establish it. No security assessment was performed and no security result was added.
