# Twiggy Genie release checklist

> **Production release snapshot — commit `efdeb080ea6f881ee49aa3b9f4659f24486b1f3e` (`efdeb08`)**  
> Live URL: https://twiggy-genie-sigma-ten.vercel.app · GitHub: https://github.com/ronakjindal906-prog/twiggy-genie

## Verified Evidence (`efdeb08`)

- Branch `main`, `origin/main`, and Vercel production deployment `twiggy-genie-fijyzdlm6-ronakjindal906-4016s-projects.vercel.app` all point to **`efdeb08` (`● Ready`)**.
- Dataset contains **120** restaurants (**6** with adversarial prompt-injection text), **3,000** dishes, **6** cities, and **40** intent records (**13** distinct request texts).
- `npm test`: **47/47** passed, 0 failed.
- `npm run eval`: **40/40** passed, **0** unverified, **0** constraint violations (`task_success_rate: 1`).
- `node scripts/walkthrough-local.mjs`: **16/16** passed.
- `npm run build`: passed (`web/dist`).
- `npm audit --omit=dev`: **0** vulnerabilities.
- Live production smoke test: **21/21** passed (static frontend, `/api/cities`, security headers, Neon auth, `/api/eval/token`, discovery/catalog, `/api/order-events` SSE, multi-order cancellation disambiguation, and exact **8** MCP tools on `/mcp`).

## Brief and Repository Deliverables

| Deliverable | Status (`efdeb08`) |
| --- | --- |
| M1 accounts and profiles | **Verified live** — registration, login, `scrypt`, SHA-256 hashed bearer sessions, Neon PostgreSQL persistence, and strict two-user isolation |
| M2 commerce | **Verified live** — dataset-backed discovery, filters, menus, closed-restaurant gating, distance-based ETA, cart, preview, lifecycle, and cancellation |
| M3 remote MCP | **Verified live** — official SDK Streamable HTTP `/mcp`, Bearer auth, **exactly 8** external tools exposed |
| M4 Genie | **Verified live** — multi-turn edits, alternatives, multi-order cancellation disambiguation, explicit confirmation |
| M5 guardrails | **Verified** — dietary/allergen/Jain filters, ₹2,000+ acknowledgement, all 6 injected restaurant descriptions treated as untrusted |
| M6 evaluations | **Verified** — `40/40`, `0` unverified, `0` constraint violations, `estimated_model_cost_inr: 0` |
| G1–G3 | **Verified live** — NDJSON tool traces, repeat-order memory (`"my usual"`), live SSE `/api/order-events` tracking |
| Bonus | Hinglish ordering, SSE live tracking, repeat-order memory, and live tool traces |
| README & Architecture | Updated to match `efdeb08` and single-function `api/dispatch.js` architecture |
| Hosting configuration | `web/dist` static frontend + **1** Serverless Function (`api/dispatch.js` via `serverless/route-adapter.js`, within Hobby limit of 12) |
| Live URL | https://twiggy-genie-sigma-ten.vercel.app (`● Ready`) |

## Remaining Operational Notes

- The in-memory auth rate limiter is per serverless instance (pair with Vercel Firewall WAF rules for global enforcement).
- Chat transcript UI bubbles reset on full page reload (cart, profile, active order tracker, and server-side `c.clarification` persist).
- Keep the public live URL available through the competition deadline and complete the AI walkthrough rehearsal using `WALKTHROUGH.md`.
