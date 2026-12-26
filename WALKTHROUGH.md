# Walkthrough rehearsal

Use this as a study guide. Explain the code in your own words and verify each example locally.

## Demonstrate the flow

1. Run `npm install`, then `npm start`. Open the local URL printed by the server.
2. Browse a city, choose a dietary preference and inspect the menu’s ETA and allergen labels.
3. Ask Genie for `order spicy food under 300`, then `make it two`. Review the bill and any higher-total acknowledgement.
4. Confirm in the review dialog. Watch the simulated status changes appear in the timeline and chat.
5. Try `my usual` after the order. Memory lasts only for the current server process.

## Explain the implementation

- `commerce.js` contains the dataset-backed catalogue, distance calculation, cart, preview and order lifecycle.
- `tools.js` defines the shared tool dispatch and JSON-RPC responses. The web planner calls the same dispatch directly.
- `genie.js` is a deterministic phrase-based planner. It asks for clarification when a quantity edit refers to multiple cart items, and offers alternatives before adding them.
- `web/src/hooks/use-genie.ts` consumes chat events and order-status updates. The local status stream ends when the order reaches a terminal state.
- A preview contains a snapshot and expires after five minutes. Cart edits invalidate the earlier preview.

## Discuss the evaluation

Run `npm test` and `npm run eval`. The report records failures, violations and unverified expectations per case. The 40 examples include repeats. The local planner has no model-call cost. A case with an unmeasured expectation is excluded from successes. The script does not establish external client compatibility or full semantic quality.

One limitation is local availability. A requested dish may not exist in the chosen city. Genie can offer a related eligible dish and waits for the user to accept it before preparing a new preview.

## State the limits

The current project is a shared, in-memory local prototype. Account and per-user functionality, the required eval-token endpoint, external MCP-client validation, persistent storage and public deployment remain incomplete. Do not present the local URL as the submission’s live link. The walkthrough and project are both scored, so describe the actual implementation and remaining gaps accurately.
