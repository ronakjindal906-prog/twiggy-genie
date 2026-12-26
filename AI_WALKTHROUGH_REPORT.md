# Twiggy Genie functional walkthrough

## Result

Local run on Node v24.21.0, npm 11.19.0, Windows. **16 passed, 0 failed, 0 blocked** among the 16 scenarios below. The named-restaurant alternative was offered and accepted in the local run. Durable database persistence and hosted behavior remain unverified. Evaluation case 6 remains unverified; this walkthrough does not measure prompt-injection behavior or establish security approval.

## Reproduce

From the project directory, using Node 22 or newer:

```powershell
npm ci
node --check scripts/walkthrough-local.mjs
node scripts/walkthrough-local.mjs
```

The script starts an ephemeral loopback HTTP server, explicitly removes `DATABASE_URL` from its process environment before importing the server, creates a fresh random account and a separate evaluation workspace, and closes the server afterward. No production database is used. It prints observed summaries without passwords, bearer tokens or confirmation references. Exit code 1 indicates at least one failed scenario. The latest observed run exited 0. Requests and responses below are summarized, with generated credentials and identifiers omitted where appropriate.

## Scenario evidence

| # | Input / request | Observed response | Result |
| --- | --- | --- | --- |
| 1 | `POST /api/auth/register` with a new generated account; `POST /api/profile` with Bengaluru, veg, peanut exclusion and ₹500 budget | Registration 201; profile returned those preferences | PASS |
| 2 | `POST /api/tools/search_restaurants` with city Bengaluru and `max_price: 500` | 18 results; first Biryani Express 31, minimum ₹124, ETA 36 min | PASS |
| 3 | `POST /api/tools/get_menu` for R031 | 15 dishes, all marked veg | PASS |
| 4 | Same menu request with profile excluding peanut | None of the 15 returned dishes listed peanut | PASS |
| 5 | Inspect first returned menu dish | Gulab Jamun, D0751, ₹187, ETA 46 min | PASS |
| 6 | `add_to_cart` for D0751; `update_cart` with quantity 2 | Quantity 2, total ₹374 | PASS |
| 7 | `view_cart` | Gulab Jamun, ₹374 | PASS |
| 8 | `preview_order` | ₹374, confirmation reference issued, no higher-total acknowledgement needed | PASS |
| 9 | `place_order` with the preview reference in a separate request | `PLACED`, ₹374 | PASS |
| 10 | `POST /api/auth/login` again, then `track_order` using the new session | `PLACED`; order retained across login in the same server process | PASS |
| 11 | `cancel_order` for the placed order | `CANCELLED` | PASS |
| 12 | `POST /api/chat` with `order spicy food under 300`, `make it two`, `clear cart`, then `something nice` | Preview, edited quantity 2, then clarification asking what to eat | PASS |
| 13 | Set Mumbai/veg/no peanut; ask `chicken biryani for two`, accept with `yes`; clear cart and ask `order chicken biryani from Chaat Darbar 92 for two`, then `yes` | General request offered 2 × Veg Dum Biryani (Combo) from Masala Cafe 68 for ₹368. Named request offered the same dish from Masala Cafe 68. Acceptance produced a preview; the script checked the different restaurant, city, open status, diet, peanut exclusion and total. | PASS |
| 14 | Add ten eligible dishes units totaling ₹2,280, then chat `review cart`, `yes`, `confirm higher total` | Preview flagged higher total; ordinary yes returned an ask; explicit higher-total confirmation placed the order | PASS |
| 15 | `mujhe spicy veg food chahiye`, then `haan` | Preview followed by “Order ho gaya! Delivery ka status timeline mein dikhega.” | PASS |
| 16 | Fresh evaluation workspace; actual SDK Streamable HTTP client connects to `/mcp`, lists and calls tools | All eight listed and executed: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`; final status `CANCELLED` | PASS |

The script contains the precise request construction and assertions. Chat responses are newline-delimited events; the script inspects the result event. Scenario 9 supplies the preview reference explicitly, while scenario 14 exercises conversational confirmation. Tracking was checked at the current status, not through every delivery stage. Cancellation was immediate while supported. Dietary checks use dataset labels and do not establish real-world allergen safety. Database-backed restart persistence requires a separate disposable development database and was not tested here.

## Demonstration for judges

1. Run the script above to show the repeatable local API and MCP evidence. Scenario 13 shows the named-restaurant alternative and its accepted preview.
2. For the browser, build with `npm run build`, then start an in-memory server with the command below. Open `http://127.0.0.1:3000`.
3. Create an account, set Bengaluru, vegetarian, peanut exclusion and a ₹500 budget. Browse results and inspect a menu.
4. Ask Genie `order spicy food under 300`, then `make it two`. Review the preview and explicitly confirm. If prompted for a higher total, review it before acknowledging.
5. Show the order timeline. Demonstrate cancellation immediately if still available, or explain the cancellation window. Try `my usual` after a non-cancelled order and `mujhe spicy veg food chahiye` in a fresh cart.
6. Show the local SDK tool list and calls from scenario 16. Explain that the planner uses deterministic phrase matching, and hosted deployment and durable persistence need separate verification.

```powershell
node -e "delete process.env.DATABASE_URL; import('./server.js').then(({createServer})=>createServer().listen(3000,'127.0.0.1'))"
```

This browser sequence is a suggested rehearsal based on the API run. Browser interactions were not independently executed in this pass. Stop the server with Ctrl+C.
